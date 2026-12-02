// Express server for Agent Claim Guardrail.

import express from 'express';
import type { Express } from 'express';
import type {
  AnswerLogEntry,
  JudgeResult,
  PolicyRule,
  Store,
  Verdict,
} from './domain/types.js';
import { MemoryStore } from './store/memory.js';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/** Create the Express app. */
export function createApp(store: Store): Express {
  const app = express();

  app.use(express.json());

  // ---------- Health ----------
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'agent-claim-guardrail' });
  });

  // ---------- Policy library ----------
  app.get('/api/policies/:team', (req, res) => {
    const { team } = req.params;
    const policies = store.listPolicies(team);
    res.json(policies);
  });

  app.post('/api/policies', (req, res) => {
    const rule = req.body as PolicyRule;
    if (!rule.id || !rule.team || !rule.phrase || !rule.severity) {
      res.status(400).json({ error: 'Missing required fields' });
      return;
    }
    store.addPolicy(rule);
    res.status(201).json(rule);
  });

  // ---------- Pre-send scan ----------
  app.post('/api/scan', (req, res) => {
    const { team, answer } = req.body as { team?: string; answer?: string };
    if (!team || !answer) {
      res.status(400).json({ error: 'team and answer are required' });
      return;
    }

    const result = store.scan(team, answer);

    // Record answer in the immutable log
    store.logAnswer(team, answer, 'system');

    res.json({
      verdict: result.verdict,
      ruleId: result.ruleId,
      reason: result.reason,
      confidence: result.confidence,
    });
  });

  // ---------- Answer log ----------
  app.get('/api/answers/:team', (req, res) => {
    const { team } = req.params;
    const all = store.getAnswerLog();
    res.json(all.filter(e => e.team === team));
  });

  app.get('/api/answers/:team/latest', (_req, res) => {
    const entry = store.lastAnswerLogEntry();
    if (!entry) {
      res.status(404).json({ error: 'No entries' });
      return;
    }
    res.json(entry);
  });

  // ---------- Review queue ----------
  app.get('/api/review/:team', (_req, res) => {
    // Review queue = flagged answers from the log
    const all = store.getAnswerLog();
    const flagged = all.filter(e => e.verdict === 'flag');
    res.json(flagged.map(e => ({ entry: e, reason: 'Flagged for review' })));
  });

  // ---------- Log integrity ----------
  app.get('/api/verify', (_req, res) => {
    const valid = store.verifyLogIntegrity();
    res.json({ valid });
  });

  // ---------- Static UI ----------
  const publicDir = path.join(__dirname, '..', 'public');
  app.use(express.static(publicDir));

  app.get('*', (_req, res) => {
    res.sendFile(path.join(publicDir, 'index.html'));
  });

  return app;
}

// ---------- Server entry point ----------
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const PORT = Number(process.env.PORT || 3000);
  const store = new MemoryStore();

  const app = createApp(store);
  app.listen(PORT, () => {
    console.log(`Agent Claim Guardrail listening on http://localhost:${PORT}`);
  });
}