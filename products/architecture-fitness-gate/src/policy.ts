/**
 * Policy pack for Architecture Fitness Gate.
 *
 * A policy pack is a YAML file that declares:
 *  - layers (named groups of file globs, e.g. "domain", "infrastructure")
 *  - rules (allowed/forbidden import edges between layers or modules)
 *  - ownership (which team/module owns which files)
 *  - change-locality budget (max files a single PR may touch)
 *
 * The evaluator takes an import graph (from import-graph.ts) plus the set of
 * changed files for a PR, and returns a verdict (pass/fail) with offending
 * dependency paths.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { parse as yamlParse } from 'yaml';
import type { ImportEdge, ImportGraph } from './import-graph.js';

/* ------------------------------------------------------------------ */
/* Types                                                              */
/* ------------------------------------------------------------------ */

export interface Layer {
  name: string;
  /** Glob patterns (relative to repo root) matching files in this layer. */
  match: string[];
}

export interface Rule {
  name: string;
  /** 'import' | 'ownership' | 'change-locality' */
  type: 'import' | 'ownership' | 'change-locality';
  /** Human description. */
  description?: string;
  /** Source layer or module glob (for import/ownership rules). */
  from?: string;
  /** Target layer or module glob (for import rules). */
  to?: string;
  /** 'allow' | 'forbid' — whether this edge is permitted. Default: forbid. */
  action?: 'allow' | 'forbid';
  /** Maximum number of files a PR may change (change-locality rules). */
  maxFiles?: number;
  /** Severity: 'error' | 'warn'. Default: 'error'. */
  severity?: 'error' | 'warn';
}

export interface Ownership {
  module: string; // glob of files owned
  owners: string[]; // team names
}

export interface ChangeLocality {
  maxFilesChanged: number;
}

export interface PolicyPack {
  version: number;
  name: string;
  description?: string;
  layers: Layer[];
  rules: Rule[];
  ownership?: Ownership[];
  changeLocality?: ChangeLocality;
}

export interface LayerMatch {
  layer: string;
  file: string;
}

export interface Violation {
  rule: string;
  type: 'import' | 'ownership' | 'change-locality';
  severity: 'error' | 'warn';
  description: string;
  /** The offending edge (for import rules). */
  edge?: ImportEdge;
  /** Offending dependency path rendered for reports. */
  path?: string;
  /** Changed file (for ownership/change-locality rules). */
  file?: string;
}

export interface Verdict {
  passed: boolean;
  policy: PolicyPack;
  violations: Violation[];
  /** Number of files evaluated / changed. */
  filesEvaluated: number;
}

/* ------------------------------------------------------------------ */
/* Loading                                                            */
/* ------------------------------------------------------------------ */

/**
 * Load a policy pack from a YAML file path.
 *
 * Throws a descriptive error if the file is missing or malformed.
 */
export function loadPolicyPack(packPath: string): PolicyPack {
  let text: string;
  try {
    text = fs.readFileSync(packPath, 'utf8');
  } catch (err) {
    throw new Error(
      `Policy pack not found or unreadable at "${packPath}": ${(err as Error).message}`,
    );
  }

  let parsed: unknown;
  try {
    parsed = yamlParse(text);
  } catch (err) {
    throw new Error(
      `Policy pack at "${packPath}" is not valid YAML: ${(err as Error).message}`,
    );
  }

  const pack = normalizePolicyPack(parsed, packPath);
  return pack;
}

/** Coerce raw parsed YAML into a validated PolicyPack, applying defaults. */
function normalizePolicyPack(parsed: unknown, packPath: string): PolicyPack {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Policy pack at "${packPath}" must be a YAML mapping, got ${typeof parsed}.`);
  }

  const raw = parsed as Record<string, unknown>;

  const version = raw['version'] ?? 1;
  if (typeof version !== 'number') {
    throw new Error(`Policy pack "${packPath}": "version" must be a number.`);
  }

  const name = typeof raw['name'] === 'string' ? raw['name'] : path.basename(packPath, '.yaml');

  const layers: Layer[] = [];
  const rawLayers = raw['layers'];
  if (Array.isArray(rawLayers)) {
    for (const l of rawLayers) {
      if (!l || typeof l !== 'object') continue;
      const layer = l as Record<string, unknown>;
      const match = Array.isArray(layer['match'])
        ? layer['match'].filter((m): m is string => typeof m === 'string')
        : typeof layer['match'] === 'string'
        ? [layer['match']]
        : [];
      layers.push({ name: String(layer['name'] ?? 'layer'), match });
    }
  }

  const rules: Rule[] = [];
  const rawRules = raw['rules'];
  if (Array.isArray(rawRules)) {
    for (const r of rawRules) {
      if (!r || typeof r !== 'object') continue;
      const rule = r as Record<string, unknown>;
      const type = String(rule['type'] ?? 'import');
      if (!['import', 'ownership', 'change-locality'].includes(type)) {
        throw new Error(
          `Policy pack "${packPath}": rule "${rule['name'] ?? '?'}": unknown type "${type}".`,
        );
      }
      rules.push({
        name: String(rule['name'] ?? 'unnamed rule'),
        type: type as 'import' | 'ownership' | 'change-locality',
        description: typeof rule['description'] === 'string' ? rule['description'] : undefined,
        from: typeof rule['from'] === 'string' ? rule['from'] : undefined,
        to: typeof rule['to'] === 'string' ? rule['to'] : undefined,
        action: (rule['action'] === 'allow' || rule['action'] === 'forbid')
          ? rule['action']
          : 'forbid',
        maxFiles: typeof rule['maxFiles'] === 'number' ? rule['maxFiles'] : undefined,
        severity: rule['severity'] === 'warn' ? 'warn' : 'error',
      });
    }
  }

  const ownership: Ownership[] = [];
  const rawOwnership = raw['ownership'];
  if (Array.isArray(rawOwnership)) {
    for (const o of rawOwnership) {
      if (!o || typeof o !== 'object') continue;
      const own = o as Record<string, unknown>;
      ownership.push({
        module: typeof own['module'] === 'string' ? own['module'] : '',
        owners: Array.isArray(own['owners'])
          ? own['owners'].filter((o): o is string => typeof o === 'string')
          : [],
      });
    }
  }

  let changeLocality: ChangeLocality | undefined;
  const rawCL = raw['changeLocality'];
  if (rawCL && typeof rawCL === 'object' && !Array.isArray(rawCL)) {
    const cl = rawCL as Record<string, unknown>;
    changeLocality = {
      maxFilesChanged:
        typeof cl['maxFilesChanged'] === 'number' ? cl['maxFilesChanged'] : 100,
    };
  }

  return {
    version,
    name,
    description: typeof raw['description'] === 'string' ? raw['description'] : undefined,
    layers,
    rules,
    ownership: ownership.length > 0 ? ownership : undefined,
    changeLocality,
  };
}

/* ------------------------------------------------------------------ */
/* Layer / module resolution                                          */
/* ------------------------------------------------------------------ */

/**
 * Determine which layers a given file path belongs to, based on glob matching.
 */
export function fileLayers(
  filePath: string,
  pack: PolicyPack,
): string[] {
  const matched: string[] = [];
  for (const layer of pack.layers) {
    for (const glob of layer.match) {
      if (globMatch(filePath, glob)) {
        matched.push(layer.name);
        break;
      }
    }
  }
  return matched;
}

/** Check whether an edge's source/destination layers satisfy the rule. */
function edgeLayerMatch(
  edge: ImportEdge,
  pack: PolicyPack,
  rule: Rule,
): { fromLayers: string[]; toLayers: string[] } {
  const fromFile = moduleIdForEdge(edge.from);
  const toValue = typeof edge.to === 'string' ? edge.to : String(edge.to);

  const fromLayers = fileLayers(fromFile, pack);
  // For the `to` side, try layer matching on the resolved file if it exists,
  // otherwise match the raw specifier against layer globs.
  const toLayers = fileLayers(toValue, pack);

  return { fromLayers, toLayers };
}

function moduleIdForEdge(filePath: string): string {
  return filePath;
}

/* ------------------------------------------------------------------ */
/* Glob matching                                                      */
/* ------------------------------------------------------------------ */

/**
 * Minimatch-subset glob match. Supports `*` (any chars except /), `**` (any
 * including /), `?` (single char), and character classes `[...]`.
 */
export function globMatch(str: string, pattern: string): boolean {
  const regex = new RegExp(
    '^' +
      pattern
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*\*/g, '___GS___')
        .replace(/\*/g, '[^/]*')
        .replace(/\?/g, '[^/]')
        .replace(/___GS___/g, '.*') +
      '$',
  );
  return regex.test(str);
}

/* ------------------------------------------------------------------ */
/* Evaluation                                                         */
/* ------------------------------------------------------------------ */

export interface EvaluateOptions {
  /** The import graph of the repository (or changed subset). */
  graph: ImportGraph;
  /** File paths changed in this PR (absolute). Used for ownership/change-locality. */
  changedFiles?: string[];
  /** Repository root (absolute). */
  root: string;
}

/**
 * Evaluate a policy pack against an import graph and changed files.
 *
 * Returns a Verdict. `passed` is false when any error-severity violation is
 * found. Warn-severity violations are recorded but do not fail the gate.
 */
export function evaluate(opts: EvaluateOptions, pack: PolicyPack): Verdict {
  const violations: Violation[] = [];
  const { graph, changedFiles = [], root } = opts;

  // Index files to layers.
  const fileToLayers = new Map<string, string[]>();
  for (const [absPath, node] of graph.nodes) {
    fileToLayers.set(absPath, fileLayers(node.relPath, pack));
  }

  // 1. Import rules: allowed / forbidden edges between layers.
  for (const edge of graph.edges) {
    const fromLayers = fileToLayers.get(edge.from) ?? [];
    // Resolve `to`: if it's a real file in the graph, use its layers; otherwise
    // match the raw specifier.
    const toNode = graph.nodes.get(edge.to);
    const toLayers = toNode ? fileToLayers.get(toNode.absPath) ?? [] : layerForSpecifier(edge.to, pack);

    for (const rule of pack.rules) {
      if (rule.type !== 'import') continue;
      if (!matchesGlob(rule.from ?? '', fromLayers, edge.from)) continue;
      if (!matchesGlob(rule.to ?? '', toLayers, edge.to)) continue;

      const violated = rule.action === 'forbid';
      if (!violated) continue; // allow rule -> nothing to flag

      violations.push({
        rule: rule.name,
        type: 'import',
        severity: rule.severity ?? 'error',
        description:
          rule.description ||
          `Forbidden import edge: ${rel(root, edge.from)} -> ${renderTo(edge)}`,
        edge,
        path: renderEdgePath(root, edge),
      });
    }
  }

  // 2. Change-locality budget.
  const clRule = pack.rules.find((r) => r.type === 'change-locality');
  if (clRule && changedFiles.length > (clRule.maxFiles ?? 100)) {
    violations.push({
      rule: clRule.name,
      type: 'change-locality',
      severity: clRule.severity ?? 'error',
      description:
        clRule.description ||
        `Change-locality budget exceeded: ${changedFiles.length} files changed (max ${clRule.maxFiles}).`,
      file: changedFiles[0],
    });
  }

  // 3. Ownership rules (placeholder structural enforcement: changed files
  // outside any owned module are flagged when ownership is configured).
  if (pack.ownership && pack.ownership.length > 0 && changedFiles.length > 0) {
    for (const file of changedFiles) {
      const rel = path.relative(root, file).split(path.sep).join('/');
      const owned = pack.ownership.some((o) => globMatch(rel, o.module));
      if (!owned) {
        violations.push({
          rule: 'module-ownership',
          type: 'ownership',
          severity: 'error',
          description: `Changed file outside any owned module: ${rel}`,
          file: file,
        });
      }
    }
  }

  const errors = violations.filter((v) => v.severity === 'error');
  return {
    passed: errors.length === 0,
    policy: pack,
    violations,
    filesEvaluated: graph.nodes.size,
  };
}

/** Resolve the layers for a raw import specifier (may be a package name). */
function layerForSpecifier(specifier: string, pack: PolicyPack): string[] {
  const matched: string[] = [];
  for (const layer of pack.layers) {
    for (const glob of layer.match) {
      if (globMatch(specifier, glob)) {
        matched.push(layer.name);
        break;
      }
    }
  }
  return matched;
}

function matchesGlob(
  ruleGlob: string,
  layers: string[],
  value: string,
): boolean {
  if (!ruleGlob) return true;
  // Direct layer-name match.
  if (layers.includes(ruleGlob)) return true;
  // Glob match against the value itself.
  if (globMatch(value, ruleGlob)) return true;
  return false;
}

function rel(root: string, abs: string): string {
  return path.relative(root, abs).split(path.sep).join('/');
}

function renderTo(edge: ImportEdge): string {
  return typeof edge.to === 'string' ? edge.to : String(edge.to);
}

function renderEdgePath(root: string, edge: ImportEdge): string {
  const from = rel(root, edge.from);
  const to = renderTo(edge);
  return `${from} -> ${to}`;
}

export default { loadPolicyPack, evaluate, globMatch, fileLayers };
