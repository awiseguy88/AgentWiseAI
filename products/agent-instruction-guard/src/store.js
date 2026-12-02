// src/store.js
// Zero-dependency, append-only audit trail persisted as JSON Lines.
//
// Public API:
//   class AuditStore { constructor(dir); append(record); list(); clear() }
//   defaultStore  // an AuditStore bound to process.cwd()

import fs from 'node:fs';
import path from 'node:path';

export class AuditStore {
  constructor(dir) {
    this.dir = dir || process.cwd();
    this.path = path.join(this.dir, '.agent-instruction-guard', 'audit.jsonl');
  }

  // Append a single record as one JSON line. Creates the directory as needed.
  append(record) {
    fs.mkdirSync(path.dirname(this.path), { recursive: true });
    fs.appendFileSync(this.path, JSON.stringify(record) + '\n', 'utf8');
    return record;
  }

  // Read all records. Returns [] when the file is missing or unreadable.
  list() {
    try {
      if (!fs.existsSync(this.path)) return [];
      const raw = fs.readFileSync(this.path, 'utf8');
      const out = [];
      for (const line of raw.split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          out.push(JSON.parse(trimmed));
        } catch {
          // Skip malformed lines rather than failing the whole read.
        }
      }
      return out;
    } catch {
      return [];
    }
  }

  // Truncate the audit log.
  clear() {
    try {
      fs.mkdirSync(path.dirname(this.path), { recursive: true });
      fs.writeFileSync(this.path, '', 'utf8');
    } catch {
      // Ignore — clearing a missing log is a no-op.
    }
  }
}

export const defaultStore = new AuditStore(process.cwd());

export default AuditStore;