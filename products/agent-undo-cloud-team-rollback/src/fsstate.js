/*
  File-state engine for agent undo/rollback.
  - captureSnapshot: records all tracked-file content hashes + blobs as baseline.
  - compareBaseline: diff current tracked files vs baseline; returns changed files.
  - restoreBaseline: restore each agent-changed file to its baseline content.
  - handles: modified tracked files, deleted tracked files, removal of untracked files agent created.

  Uses node:child_process {execSync} for git commands.
  Uses db.js DB operations for persistence + audit.js ledger.

  All functions take an open db connection (from db.openDb).
*/

const { execSync } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');

const dbMod = require('./db');
const { hashContent } = dbMod;

/**
 * Register a repo project: create .agent-undo/ config + capture initial baseline snapshot.
 * @param {Object} db - open SQLite database
 * @param {string} sessionId - session identifier
 * @param {string} repoPath - path to git repo
 * @returns {Promise<Object>} registered info
 */
async function registerRepo(db, sessionId, repoPath) {
  const agentUndoDir = path.join(repoPath, '.agent-undo');
  fs.mkdirSync(agentUndoDir, { recursive: true });

  const config = {
    project_id: sessionId,
    repo_path: repoPath,
    created_at: new Date().toISOString()
  };
  fs.writeFileSync(
    path.join(agentUndoDir, 'config.json'),
    JSON.stringify(config, null, 2)
  );

  // Capture baseline snapshot
  const snapshots = await captureSnapshot(db, sessionId, repoPath);

  return { session_id: sessionId, config, snapshot_count: snapshots.length };
}

/**
 * Capture baseline of all tracked files in a git repo for a session.
 * @param {Object} db - open SQLite database
 * @param {string} sessionId - session identifier
 * @param {string} repoPath - path to git repo
 * @returns {Promise<Array>} array of {file_relpath, content_hash, content_blob}
 */
async function captureSnapshot(db, sessionId, repoPath) {
  // Run git ls-files to get all tracked file paths
  let rawFiles;
  try {
    rawFiles = execSync('git ls-files', { cwd: repoPath, encoding: 'utf-8' })
      .trim()
      .split('\n')
      .filter(f => f.length > 0);
  } catch (e) {
    throw new Error(`Not a git repo: ${repoPath}`);
  }

  const timestamp = new Date().toISOString();
  const rows = [];

  for (const relPath of rawFiles) {
    try {
      const content = execSync(`cat "${path.join(repoPath, relPath)}"`, { encoding: 'utf-8' });
      const hash = hashContent(content);
      rows.push({
        file_relpath: relPath,
        content_hash: hash,
        content: Buffer.from(content, 'utf-8'),
        is_deleted: 0,
        created_at: timestamp
      });
    } catch (e) {
      // File deleted between git ls-files and read
      rows.push({
        file_relpath: relPath,
        content_hash: '',
        content: Buffer.alloc(0),
        is_deleted: 1,
        created_at: timestamp
      });
    }
  }

  // Persist via db.js
  dbMod.upsertSession(db, sessionId, repoPath, timestamp);
  dbMod.insertSnapshotRows(db, sessionId, rows);

  return rows;
}

/**
 * Compare current tracked-file state vs baseline snapshot.
 * @param {Object} db - open SQLite database
 * @param {string} sessionId - session identifier
 * @param {string} repoPath - path to git repo
 * @returns {Promise<Array>} array of change records
 */
async function compareBaseline(db, sessionId, repoPath) {
  const baselineRows = dbMod.getBaselineRows(db, sessionId);
  const baselineMap = new Map();
  for (const r of baselineRows) {
    baselineMap.set(r.file_relpath, {
      content_hash: r.content_hash,
      exists: true,
      is_deleted: r.is_deleted === 1
    });
  }

  // Current tracked files via git ls-files
  let currentFiles;
  try {
    currentFiles = execSync('git ls-files', { cwd: repoPath, encoding: 'utf-8' })
      .trim()
      .split('\n')
      .filter(f => f.length > 0);
  } catch (e) {
    throw new Error(`Not a git repo: ${repoPath}`);
  }

  // Map current tracked files -> hash
  const currentMap = new Map();
  for (const relPath of currentFiles) {
    let hash = '';
    let exists = false;
    let content = null;
    try {
      const contentResult = execSync(`cat "${path.join(repoPath, relPath)}"`, { encoding: 'utf-8' });
      hash = hashContent(contentResult);
      exists = true;
      content = contentResult;
    } catch (e) {
      // File deleted from working tree but tracked (removed from index)
      exists = false;
    }
    currentMap.set(relPath, { hash, exists, content });
  }

  // Also capture untracked files: git status --porcelain --untracked-files=all
  let untrackedPaths = [];
  try {
    const status = execSync(`git status --porcelain --untracked-files=all`, {
      cwd: repoPath,
      encoding: 'utf-8'
    })
      .trim()
      .split('\n')
      .filter(f => f.length > 0)
      .filter(f => f.startsWith('??'))
      .map(f => f.substring(3).trim());
    untrackedPaths = status;
  } catch (e) {
    // ignore
  }

  // Compare: for each tracked file in current state, compare to baseline
  const changes = [];

  for (const relPath of currentFiles) {
    const current = currentMap.get(relPath);
    const baseline = baselineMap.get(relPath);

    if (!baseline) {
      // File in current but not in baseline — new or first capture. Skip.
      continue;
    }

    if (!current.exists && baseline.exists) {
      // Agent deleted a previously tracked file
      changes.push({
        file: relPath,
        action: 'deleted',
        hash_before: baseline.content_hash,
        hash_after: null,
        content_before: null,
        content_after: null,
        was_deleted_by_agent: true
      });
      continue;
    }

    if (!current.exists && !baseline.exists) {
      // Both deleted — nothing to compare
      continue;
    }

    if (current.exists && baseline.exists && current.hash !== baseline.content_hash) {
      // Content hash changed — agent modified the file
      changes.push({
        file: relPath,
        action: 'modified',
        hash_before: baseline.content_hash,
        hash_after: current.hash,
        content_before: null, // will be read from baseline blob in restore
        content_after: current.content,
        was_modified_by_agent: true
      });
    }
    // else: content hash unchanged — developer work preserved (no agent change to this file)
  }

  // Also check for files that existed in baseline but are now missing from tracked (deleted from index)
  for (const [relPath, baseline] of baselineMap) {
    if (!currentMap.has(relPath) && !untrackedPaths.includes(relPath)) {
      changes.push({
        file: relPath,
        action: 'deleted_from_git',
        hash_before: baseline.content_hash,
        hash_after: null,
        content_before: null,
        content_after: null,
        was_deleted_by_agent: false
      });
    }
  }

  // Untracked files created by the agent should be removed on rollback
  for (const untrackedPath of untrackedPaths) {
    if (!baselineMap.has(untrackedPath) && !currentMap.has(untrackedPath)) {
      changes.push({
        file: untrackedPath,
        action: 'new_untracked',
        hash_before: null,
        hash_after: null,
        was_created_by_agent: true
      });
    }
  }

  return changes;
}

/**
 * Restore all agent-changed files to their baseline content.
 * @param {Object} db - open SQLite database
 * @param {string} sessionId - session identifier
 * @param {string} repoPath - path to git repo
 * @returns {Promise<Array>} restored records
 */
async function restoreBaseline(db, sessionId, repoPath) {
  const changes = await compareBaseline(db, sessionId, repoPath);
  const timestamp = new Date().toISOString();
  const restored = [];

  for (const ch of changes) {
    if (ch.action === 'deleted' || ch.action === 'deleted_from_git') {
      // Restore deleted file from baseline content
      const baselineRows = dbMod.getBaselineRows(db, sessionId);
      const baselineRow = baselineRows.find(r => r.file_relpath === ch.file);
      if (baselineRow && baselineRow.content) {
        const content = Buffer.from(baselineRow.content).toString('utf-8');
        try {
          const targetPath = path.join(repoPath, ch.file);
          require('fs').writeFileSync(targetPath, content);
          restored.push({
            file: ch.file,
            action: 'restored_deleted',
            previous_hash: ch.hash_before
          });
        } catch (e) {
          restored.push({ file: ch.file, action: 'restore_failed', error: e.message });
        }
      }
    } else if (ch.action === 'modified') {
      // Restore modified file from baseline content
      const baselineRows = dbMod.getBaselineRows(db, sessionId);
      const baselineRow = baselineRows.find(r => r.file_relpath === ch.file);
      if (baselineRow && baselineRow.content) {
        const content = Buffer.from(baselineRow.content).toString('utf-8');
        try {
          const targetPath = path.join(repoPath, ch.file);
          require('fs').writeFileSync(targetPath, content);
          restored.push({
            file: ch.file,
            action: 'restored_modified',
            previous_hash: ch.hash_before
          });
        } catch (e) {
          restored.push({ file: ch.file, action: 'restore_failed', error: e.message });
        }
      }
    }
    // unchanged files — left alone; developer work preserved
  }

  return restored;
}

module.exports = {
  registerRepo,
  captureSnapshot,
  compareBaseline,
  restoreBaseline
};