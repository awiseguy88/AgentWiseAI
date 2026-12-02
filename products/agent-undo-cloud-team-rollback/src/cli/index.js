#!/usr/bin/env node
/*
  agent-undo CLI — register / snapshot / preview / rollback
  Usage:
    agent-undo register <repoPath> [--session <id>]
    agent-undo snapshot --session <id> [--path <repoPath>]
    agent-undo preview --session <id> [--path <repoPath>]
    agent-undo rollback --session <id> [--path <repoPath>]
*/

const fs = require('node:fs');
const path = require('node:path');

const dbMod = require('../db');
const fsstate = require('../fsstate');
const audit = require('../audit');

const DEFAULT_DB_PATH = dbMod.DEFAULT_DB_PATH;

function openDb(repoPath) {
  // Persist DB relative to repo, default path is fine
  return dbMod.openDb(DEFAULT_DB_PATH);
}

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next && !next.startsWith('--')) {
        args[key] = next;
        i++;
      } else {
        args[key] = true;
      }
    }
  }
  return args;
}

async function main() {
  const argv = process.argv;
  const flags = parseArgs(argv);
  const cmd = flags.command || argv[2];

  switch (cmd) {
    case 'register': {
      const rp = flags.path || flags.repoPath || argv[3] || process.cwd();
      const sessionId = flags.session || `${Date.now()}:${Math.random().toString(36).slice(2)}`;
      const conn = openDb(rp);
      const result = await fsstate.registerRepo(conn, sessionId, rp);
      conn.close();
      console.log(`Registered repo: ${rp}`);
      console.log(`Session ID: ${result.session_id}`);
      console.log(`Config written to ${rp}/.agent-undo/config.json`);
      process.exit(0);
    }
    case 'snapshot': {
      const sessionId = flags.session;
      const rp = flags.path || process.cwd();
      if (!sessionId) {
        console.error('Usage: agent-undo snapshot --session <id> [--path <repoPath>]');
        process.exit(1);
      }
      const conn = openDb(rp);
      const snapshots = await fsstate.captureSnapshot(conn, sessionId, rp);
      // Record snapshot operation in audit
      audit.insertAuditEntry(conn, sessionId, 'snapshot', JSON.stringify({ count: snapshots.length }));
      conn.close();
      console.log(`Snapshot captured for session ${sessionId}: ${snapshots.length} tracked files`);
      process.exit(0);
    }
    case 'preview': {
      const sessionId = flags.session;
      const rp = flags.path || process.cwd();
      if (!sessionId) {
        console.error('Usage: agent-undo preview --session <id> [--path <repoPath>]');
        process.exit(1);
      }
      const conn = openDb(rp);
      const changes = await fsstate.compareBaseline(conn, sessionId, rp);
      conn.close();
      console.log(`Agent changes vs baseline for session ${sessionId}:`);
      if (changes.length === 0) {
        console.log('(no agent changes detected — developer work untouched)');
      } else {
        for (const ch of changes) {
          console.log(
            `  - ${ch.file}: ${ch.action} (before: ${ch.hash_before || '-'}, after: ${ch.hash_after || '-'})`
          );
        }
      }
      process.exit(0);
    }
    case 'rollback': {
      const sessionId = flags.session;
      const rp = flags.path || process.cwd();
      if (!sessionId) {
        console.error('Usage: agent-undo rollback --session <id> [--path <repoPath>]');
        process.exit(1);
      }
      const conn = openDb(rp);
      const restored = await fsstate.restoreBaseline(conn, sessionId, rp);
      // Record rollback operation in audit ledger
      audit.insertAuditEntry(
        conn,
        sessionId,
        'rollback',
        JSON.stringify(restored.map(r => ({ file: r.file, action: r.action })))
      );
      conn.close();
      console.log(`Rollback complete for session ${sessionId}:`);
      if (restored.length === 0) {
        console.log('(nothing to restore — no agent changes detected)');
      } else {
        for (const r of restored) {
          console.log(
            `  - ${r.file}: ${r.action}${r.previous_hash ? ` (restored to hash ${r.previous_hash})` : ''}`
          );
        }
      }
      console.log('Developer uncommitted work preserved (only agent-changed files were restored).');
      process.exit(0);
    }
    case 'audit':
    case 'verify': {
      const sessionId = flags.session || process.env.SESSION_ID;
      const conn = openDb(process.cwd());
      const { valid, reason } = audit.verifyAuditChain(conn, sessionId);
      conn.close();
      if (valid) {
        console.log(`Audit chain valid for session ${sessionId || '(all sessions)'}.`);
      } else {
        console.error(`Audit chain INVALID for session ${sessionId}: ${reason}`);
        process.exit(1);
      }
      process.exit(0);
    }
    case 'help':
    default:
      console.log('agent-undo — undo & rollback AI agent changes');
      console.log('');
      console.log('Commands:');
      console.log('  register <repoPath> [--session <id>]   Register a project repo');
      console.log('  snapshot --session <id> [--path <repoPath>]  Capture baseline snapshot');
      console.log('  preview --session <id> [--path <repoPath>]   Show agent changes vs baseline');
      console.log('  rollback --session <id> [--path <repoPath>]  Restore agent-changed files');
      console.log('  verify --session <id>                  Verify tamper-evident audit chain');
      process.exit(0);
  }
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});