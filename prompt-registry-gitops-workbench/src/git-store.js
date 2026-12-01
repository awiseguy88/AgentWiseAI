import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const exec = promisify(execFile);

async function git(dir, args) {
  const { stdout, stderr } = await exec('git', ['-C', dir, ...args]);
  return { stdout: stdout.trim(), stderr: stderr.trim() };
}

export async function initRepo(dir) {
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  if (!existsSync(join(dir, '.git'))) {
    await git(dir, ['init']);
    try { await git(dir, ['config', 'user.email', '18493653+awiseguy88@users.noreply.github.com']); } catch {}
    try { await git(dir, ['config', 'user.name', 'awiseguy88']); } catch {}
  }
  return dir;
}

export async function saveBundle({ dir, name, version, yaml, actor, message }) {
  await initRepo(dir);
  const relPath = `bundles/${name}/${version}/bundle.yaml`;
  const fullPath = join(dir, relPath);
  mkdirSync(dirname(fullPath), { recursive: true });
  writeFileSync(fullPath, yaml, 'utf8');
  await git(dir, ['add', relPath]);
  try {
    await git(dir, ['commit', '-m', message || `bundle: ${name}@${version}`]);
  } catch (e) {
    // nothing to commit? still resolve HEAD
    if (!/nothing to commit/i.test(String(e?.stderr || e?.message || ''))) {
      throw e;
    }
  }
  let commit = '';
  try { commit = (await git(dir, ['rev-parse', 'HEAD'])).stdout; } catch {}
  return { path: relPath, commit };
}

export async function readBundleFile({ dir, name, version }) {
  const { readFile } = await import('node:fs/promises');
  const relPath = `bundles/${name}/${version}/bundle.yaml`;
  return readFile(join(dir, relPath), 'utf8');
}