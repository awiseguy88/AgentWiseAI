/**
 * Unit tests for the import-graph analyzer and policy evaluator.
 *
 * These run under `node --test` against the compiled output in dist/tests/.
 */

import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { buildGraph } from '../import-graph.js';
import { loadPolicyPack, evaluate, type PolicyPack, type Verdict } from '../policy.js';

/** Resolve a fixture path relative to this test file's directory. */
function fixture(rel: string): string {
  return new URL(`../../fixtures/demo-repo/${rel}`, import.meta.url).pathname;
}

function pathJoin(a: string, b: string): string {
  return a.replace(/\/+$/, '') + '/' + b.replace(/^\/+/, '');
}

/** Build a policy pack object inline (no YAML file needed). */
function makePack(overrides: Partial<PolicyPack> = {}): PolicyPack {
  return {
    version: 1,
    name: 'test-policy',
    description: 'test',
    layers: [
      { name: 'domain', match: ['src/domain/**'] },
      { name: 'infrastructure', match: ['src/infrastructure/**'] },
      { name: 'application', match: ['src/application/**'] },
    ],
    rules: [
      {
        name: 'no-domain-to-infrastructure',
        type: 'import',
        from: 'domain',
        to: 'infrastructure',
        action: 'forbid',
        severity: 'error',
        description: 'domain must not import infrastructure',
      },
      {
        name: 'change-locality',
        type: 'change-locality',
        maxFiles: 25,
        severity: 'warn',
      },
    ],
    changeLocality: { maxFilesChanged: 25 },
    ...overrides,
  };
}

test('buildGraph finds domain -> infrastructure edge', () => {
  const repo = fixture('');
  const graph = buildGraph({ root: repo, ignore: ['node_modules/', '.git/', 'dist/'] });

  const edge = graph.edges.find(
    (e) =>
      e.from.endsWith('src/domain/order.ts') &&
      typeof e.to === 'string' &&
      e.to.endsWith('src/infrastructure/db.ts'),
  );

  assert.ok(edge, 'Expected domain -> infrastructure import edge');
  assert.equal(edge!.kind, 'esm');
  assert.equal(edge!.specifier, '../infrastructure/db');
  assert.ok(edge!.line >= 1);
});

test('policy fails when domain imports infrastructure', () => {
  const repo = fixture('');
  const graph = buildGraph({ root: repo, ignore: ['node_modules/', '.git/', 'dist/'] });
  const pack = makePack();

  const verdict: Verdict = evaluate({ graph, root: repo }, pack);

  assert.ok(!verdict.passed, 'Expected gate to fail');
  assert.ok(
    verdict.violations.some(
      (v) => v.type === 'import' && v.severity === 'error' && v.rule === 'no-domain-to-infrastructure',
    ),
    'Expected a forbidden domain->infrastructure import violation',
  );

  const pathViolations = verdict.violations.filter((v) => Boolean(v.path));
  assert.ok(pathViolations.length > 0, 'Expected violations with dependency paths');
  console.log('Offending path(s):', pathViolations.map((v) => v.path));
});

test('policy passes when domain does NOT import infrastructure', () => {
  const repo = fixture('');
  const graph = buildGraph({
    root: repo,
    include: [
      pathJoin(repo, 'src/domain/order.test.ts'),
      pathJoin(repo, 'src/application/order-service.ts'),
    ],
    ignore: ['node_modules/', '.git/', 'dist/'],
  });

  const bad = graph.edges.filter(
    (e) => e.from.endsWith('src/domain/order.ts') && e.to.endsWith('src/infrastructure/db.ts'),
  );
  assert.equal(bad.length, 0);

  const pack = makePack();
  const verdict: Verdict = evaluate({ graph, root: repo }, pack);

  const errors = verdict.violations.filter((v) => v.severity === 'error');
  assert.equal(
    errors.length,
    0,
    `Expected no errors, got: ${errors.map((v) => v.description).join(', ')}`,
  );
  assert.ok(verdict.passed, 'Expected gate to pass');
});

test('repo with no policy pack is reported as unconfigured', () => {
  // Simulating the server path: findPolicyPack returns null.
  // Loading a non-existent policy pack must throw, not silently pass.
  const repo = fixture('');
  let thrown = false;
  try {
    loadPolicyPack(repo);
  } catch {
    thrown = true;
  }
  assert.ok(thrown, 'Loading a non-existent policy pack should throw, not silently pass');
});