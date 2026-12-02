/**
 * Import graph analyzer for Architecture Fitness Gate.
 *
 * Scans JS/TS source files for import/export/require statements, builds a
 * dependency graph (edges between source files / modules), and exposes queries
 * used by the policy evaluator to find forbidden edges, ownership violations,
 * and change-locality problems.
 *
 * Resolution rules:
 *  - Relative imports resolved against the importing file's directory.
 *  - Bare/package imports kept as-is (evaluated against policy by module name).
 *  - Extensions `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`, `.json`,
 *    `index.ts`/`index.js` are tried when a path lacks an extension.
 *  - Paths are normalized and deduplicated.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import * as url from 'node:url';

export const SOURCE_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'];
export const INDEX_FILES = ['index.ts', 'index.tsx', 'index.js', 'index.jsx', 'index.mjs', 'index.cjs'];

export interface ImportEdge {
  /** The importing file (absolute path). */
  from: string;
  /** The imported module path (resolved absolute path when resolvable, otherwise raw specifier). */
  to: string;
  /** Raw specifier as written in source. */
  specifier: string;
  /** Kind of import statement. */
  kind: 'esm' | 'require' | 'dynamic' | 're-export';
  /** Line number (1-based) in the source file. */
  line: number;
  /** Imported binding name, if a named import (e.g. `import { Foo }`). */
  binding?: string;
}

export interface ImportGraph {
  /** All nodes (files) discovered, keyed by absolute path. */
  nodes: Map<string, FileNode>;
  /** All directed edges. */
  edges: ImportEdge[];
}

export interface FileNode {
  /** Absolute path of the file. */
  absPath: string;
  /** Relative path from repo root (used in reports). */
  relPath: string;
  /** Module identifier used for policy matching (default: relPath). */
  moduleId: string;
  /** Import edges originating from this file. */
  imports: ImportEdge[];
}

/** Options for building the graph. */
export interface BuildGraphOptions {
  /** Repository root (absolute). All paths resolved relative to this. */
  root: string;
  /** File extensions treated as source. Defaults to SOURCE_EXTENSIONS. */
  extensions?: string[];
  /** File paths to include (absolute), or all source files under root if omitted. */
  include?: string[];
  /** Glob-style ignore patterns (minimatch subset). */
  ignore?: string[];
}

/**
 * Normalize a file path: strip trailing separators, resolve `..`/`.` segments,
 * and use forward slashes consistently.
 */
export function normalize(p: string): string {
  return path.normalize(p).split(path.sep).join('/');
}

/**
 * Try to resolve an import specifier to a real file on disk.
 *
 * Returns the resolved absolute path if found, otherwise null.
 */
function resolveSpecifier(
  specifier: string,
  importerDir: string,
  options: BuildGraphOptions,
): string | null {
  const exts = options.extensions ?? SOURCE_EXTENSIONS;

  // Package / bare imports are not resolved to a file; keep the raw specifier.
  if (!specifier.startsWith('.') && !specifier.startsWith('/')) {
    return null;
  }

  const base = path.resolve(importerDir, specifier);

  // 1. Direct file match (with or without extension).
  if (fs.existsSync(base) && fs.statSync(base).isFile()) {
    return base;
  }
  for (const ext of exts) {
    const candidate = base + ext;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }

  // 2. Directory index match.
  if (fs.existsSync(base) && fs.statSync(base).isDirectory()) {
    for (const index of INDEX_FILES) {
      const candidate = path.join(base, index);
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
  }

  return null;
}

/** Extract import statements from a single source file's text. */
function extractImports(
  filePath: string,
  source: string,
): ImportEdge[] {
  const edges: ImportEdge[] = [];
  const lines = source.split('\n');

  // Regexes for the import forms we care about.
  const esmDefault = /^\s*import\s+(?:[^\s'"]+\s+from\s+)?['"]([^'"]+)['"]/;
  const esmNamed = /^\s*import\s*\{[\s\S]*?\}\s*from\s*['"]([^'"]+)['"]/;
  const esmNamespace = /^\s*import\s*\*\s*as\s+\w+\s+from\s*['"]([^'"]+)['"]/;
  const esmSideEffect = /^\s*import\s*['"]([^'"]+)['"]/;
  const requireCall = /(?:^|[^\w.])require\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  const dynamicImport = /import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  const reExport = /^\s*export\s*\{[\s\S]*?\}\s*from\s*['"]([^'"]+)['"]/;
  const reExportAll = /^\s*export\s*\*\s+from\s*['"]([^'"]+)['"]/;
  const reExportAs = /^\s*export\s*\*?\s*as\s+\w+\s+from\s*['"]([^'"]+)['"]/;

  lines.forEach((line, index) => {
    const lineNo = index + 1;

    // ESM named import: import { Foo } from 'path'
    let m = line.match(esmNamed);
    if (m) {
      edges.push({
        from: filePath,
        to: '', // resolved later
        specifier: m[1],
        kind: 'esm',
        line: lineNo,
      });
      return;
    }

    // ESM default + named: import Foo, { Bar } from 'path'
    m = line.match(esmDefault);
    if (m) {
      edges.push({
        from: filePath,
        to: '',
        specifier: m[1],
        kind: 'esm',
        line: lineNo,
      });
      return;
    }

    // ESM namespace: import * as Foo from 'path'
    m = line.match(esmNamespace);
    if (m) {
      edges.push({
        from: filePath,
        to: '',
        specifier: m[1],
        kind: 'esm',
        line: lineNo,
      });
      return;
    }

    // ESM side-effect: import 'path'
    m = line.match(esmSideEffect);
    if (m) {
      edges.push({
        from: filePath,
        to: '',
        specifier: m[1],
        kind: 'esm',
        line: lineNo,
      });
      return;
    }

    // CommonJS require('path')
    const reqMatches = line.matchAll(requireCall);
    for (const rm of reqMatches) {
      edges.push({
        from: filePath,
        to: '',
        specifier: rm[1],
        kind: 'require',
        line: lineNo,
      });
    }

    // Dynamic import('path')
    const dynMatches = line.matchAll(dynamicImport);
    for (const dm of dynMatches) {
      edges.push({
        from: filePath,
        to: '',
        specifier: dm[1],
        kind: 'dynamic',
        line: lineNo,
      });
    }

    // Re-export: export { Foo } from 'path'
    m = line.match(reExport);
    if (m) {
      edges.push({
        from: filePath,
        to: '',
        specifier: m[1],
        kind: 're-export',
        line: lineNo,
      });
      return;
    }

    // Re-export all: export * from 'path'
    m = line.match(reExportAll);
    if (m) {
      edges.push({
        from: filePath,
        to: '',
        specifier: m[1],
        kind: 're-export',
        line: lineNo,
      });
      return;
    }

    // Re-export as: export * as Foo from 'path'
    m = line.match(reExportAs);
    if (m) {
      edges.push({
        from: filePath,
        to: '',
        specifier: m[1],
        kind: 're-export',
        line: lineNo,
      });
      return;
    }
  });

  return edges;
}

/** Read a file's text, returning null if it cannot be read. */
function readText(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

/**
 * Build an import graph for a repository.
 *
 * Walks `options.root` for source files, extracts imports from each, and
 * resolves relative imports to absolute file paths where possible.
 */
export function buildGraph(options: BuildGraphOptions): ImportGraph {
  const root = normalize(options.root);
  const exts = new Set(options.extensions ?? SOURCE_EXTENSIONS);
  const nodes = new Map<string, FileNode>();
  const edges: ImportEdge[] = [];

  // Collect source files.
  let files: string[] = [];
  if (options.include && options.include.length > 0) {
    files = options.include.filter((f) => {
      const rel = normalize(path.relative(root, f));
      return !isIgnored(rel, options.ignore ?? []);
    });
  } else {
    files = walkSourceFiles(root, exts, options.ignore ?? []);
  }

  // Create nodes for each file.
  for (const file of files) {
    const absPath = normalize(file);
    const relPath = normalize(path.relative(root, absPath));
    nodes.set(absPath, {
      absPath,
      relPath,
      moduleId: relPath,
      imports: [],
    });
  }

  // Extract + resolve edges for each file.
  for (const [absPath, node] of nodes) {
    const source = readText(absPath);
    if (source === null) continue;

    const rawEdges = extractImports(absPath, source);
    const importerDir = path.dirname(absPath);

    for (const raw of rawEdges) {
      const resolved = resolveSpecifier(raw.specifier, importerDir, options);
      const edge: ImportEdge = {
        ...raw,
        from: absPath,
        to: resolved ?? raw.specifier,
        specifier: raw.specifier,
      };
      edges.push(edge);
      node.imports.push(edge);
    }
  }

  return { nodes, edges };
}

/** Walk a directory tree collecting source files (non-recursive into node_modules, .git, dist, build). */
function walkSourceFiles(
  dir: string,
  exts: Set<string>,
  ignore: string[],
): string[] {
  const results: string[] = [];
  const stack: string[] = [dir];

  while (stack.length > 0) {
    const current = stack.pop()!;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      const full = path.join(current, entry.name);
      const rel = normalize(path.relative(dir, full));

      if (isIgnored(rel, ignore)) continue;
      if (entry.isDirectory()) {
        // Skip common non-source directories.
        if (
          entry.name === 'node_modules' ||
          entry.name === '.git' ||
          entry.name === 'dist' ||
          entry.name === 'build' ||
          entry.name === '.next' ||
          entry.name === '.out'
        ) {
          continue;
        }
        stack.push(full);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name);
        if (exts.has(ext)) {
          results.push(full);
        }
      }
    }
  }

  return results.sort();
}

/** Minimatch-subset ignore matcher: supports `*` wildcards and directory prefixes. */
function isIgnored(relPath: string, patterns: string[]): boolean {
  for (const pat of patterns) {
    const p = normalize(pat);
    if (p.endsWith('/')) {
      // Directory prefix: ignore anything under that directory.
      if (relPath.startsWith(p.slice(0, -1)) || relPath === p.slice(0, -1)) {
        return true;
      }
    } else if (p.includes('*')) {
      // Simple glob match.
      if (globMatch(relPath, p)) return true;
    } else {
      if (relPath === p) return true;
    }
  }
  return false;
}

/** Simple glob matcher supporting `*` (any chars except /) and `**` (any). */
function globMatch(str: string, pattern: string): boolean {
  const regex = new RegExp(
    '^' +
      pattern
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*\*/g, '.*')
        .replace(/\*/g, '[^/]*') +
      '$',
  );
  return regex.test(str);
}

/**
 * Convert an absolute file path to a module identifier suitable for policy
 * matching. Defaults to the relative path from repo root (forward slashes).
 */
export function moduleIdFor(filePath: string, root: string): string {
  return normalize(path.relative(root, filePath));
}

/**
 * Find all edges whose `to` module matches a forbidden pattern, returning the
 * offending edge with source file context.
 */
export function findForbiddenEdges(
  graph: ImportGraph,
  forbidden: Array<{ from?: string | RegExp; to?: string | RegExp }>,
): ImportEdge[] {
  const result: ImportEdge[] = [];
  for (const edge of graph.edges) {
    for (const rule of forbidden) {
      if (rule.from && !matchPattern(rule.from, moduleIdFor(edge.from, ''))) continue;
      if (rule.to && !matchPattern(rule.to, edge.to)) continue;
      result.push(edge);
      break;
    }
  }
  return result;
}

/** Match a pattern (string exact or RegExp) against a value. */
function matchPattern(pattern: string | RegExp, value: string): boolean {
  if (pattern instanceof RegExp) return pattern.test(value);
  return value === pattern || value.startsWith(pattern + '/') || value === pattern.replace(/\/$/, '');
}

export default { buildGraph, findForbiddenEdges, moduleIdFor, normalize };
