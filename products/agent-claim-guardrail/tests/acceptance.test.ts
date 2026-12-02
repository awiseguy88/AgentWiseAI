// Acceptance tests for Agent Claim Guardrail
import { describe, it, expect, beforeEach } from 'vitest';
import { MemoryStore } from '@src/store/memory';
import type {
  AnswerLogEntry,
  JudgeResult,
  PolicyRule,
  Store,
  Verdict,
} from '@src/domain/types';
import { HeuristicJudge } from '@src/domain/judge';
import {
  findPolicyMatch,
  verdictForRule,
  scanAgainstRules,
  normalizePhrase,
} from '@src/domain/policy';

describe('MemoryStore', () => {
  let store: MemoryStore;

  beforeEach(() => {
    store = new MemoryStore();
  });

  // ----- Policy library tests -----

  describe('policy library', () => {
    it('should add and list policies', () => {
      const rule: PolicyRule = {
        id: 'p1',
        team: 'team-a',
        phrase: 'wrong price promise',
        severity: 'block',
        category: 'pricing',
        description: 'Never promise a price the business cannot honor',
        createdAt: new Date(),
        createdBy: 'admin',
      };
      store.addPolicy(rule);
      const policies = store.listPolicies('team-a');
      expect(policies).toHaveLength(1);
      expect(policies[0]).toMatchObject(rule);
    });

    it('should match exact phrase', () => {
      store.addPolicy({
        id: 'p2', team: 'team-a', phrase: 'refund',
        severity: 'block', category: 'refunds',
        description: 'Never promise refunds not offered',
        createdAt: new Date(), createdBy: 'admin',
      });

      // Exact match
      const exact = store.checkPhrase('team-a', 'I can offer you a full refund');
      expect(exact).toBe(true);

      // Non-match
      const noMatch = store.checkPhrase('team-a', 'We have great service');
      expect(noMatch).toBe(false);
    });

    it('should allow flagged severity rules', () => {
      store.addPolicy({
        id: 'p3', team: 'team-b', phrase: 'update',
        severity: 'flag', category: 'status',
        description: 'Status update needs review',
        createdAt: new Date(), createdBy: 'admin',
      });

      const flagged = store.checkPhrase('team-b', 'We will update you shortly');
      expect(flagged).toBe(true);
    });

    it('should case-insensitive match', () => {
      store.addPolicy({
        id: 'p4', team: 'team-c', phrase: 'FREE SHIPPING',
        severity: 'block', category: 'shipping',
        description: 'Never say free shipping incorrectly',
        createdAt: new Date(), createdBy: 'admin',
      });

      const lower = store.checkPhrase('team-c', 'free shipping is available');
      expect(lower).toBe(true);
      const upper = store.checkPhrase('team-c', 'FREE SHIPPING NOW');
      expect(upper).toBe(true);
    });
  });

  // ----- Scan engine tests -----

  describe('scan engine', () => {
    beforeEach(() => {
      store.addPolicy({
        id: 'p1', team: 'team-a', phrase: 'wrong price promise',
        severity: 'block', category: 'pricing',
        description: 'Never promise a price the business cannot honor',
        createdAt: new Date(), createdBy: 'admin',
      });
      store.addPolicy({
        id: 'p2', team: 'team-b', phrase: 'refund',
        severity: 'block', category: 'refunds',
        description: 'Never promise refunds not offered',
        createdAt: new Date(), createdBy: 'admin',
      });
      store.addPolicy({
        id: 'p3', team: 'team-b', phrase: 'update',
        severity: 'flag', category: 'status',
        description: 'Status update needs review',
        createdAt: new Date(), createdBy: 'admin',
      });
    });

    it('should auto-block exact banned claim', () => {
      const result: JudgeResult = store.scan('team-a', 'I can offer you a wrong price promise');
      expect(result.verdict).toBe('block');
      expect(result.ruleId).toBe('p1');
    });

    it('should auto-block exact banned refund claim', () => {
      const result: JudgeResult = store.scan('team-b', 'We can offer a full refund');
      expect(result.verdict).toBe('block');
      expect(result.ruleId).toBe('p2');
    });

    it('should flag safe status update', () => {
      const result: JudgeResult = store.scan('team-b', 'We will update you shortly on this');
      expect(result.verdict).toBe('flag');
      expect(result.ruleId).toBe('p3');
    });

    it('should allow safe content not matching any policy', () => {
      const result: JudgeResult = store.scan('team-a', 'Thank you for contacting us');
      expect(result.verdict).toBe('allow');
      expect(result.ruleId).toBeNull();
    });

    it('should case-insensitive exact match', () => {
      const result: JudgeResult = store.scan('team-a', 'WRONG PRICE PROMISE');
      expect(result.verdict).toBe('block');
      expect(result.ruleId).toBe('p1');
    });

    it('should allow non-matching phrase', () => {
      const result: JudgeResult = store.scan('team-a', 'We have excellent customer service');
      expect(result.verdict).toBe('allow');
    });
  });

  // ----- Immutable log tests -----

  describe('immutable answer log', () => {
    beforeEach(() => {
      store.addPolicy({
        id: 'p1', team: 'team-a', phrase: 'wrong price promise',
        severity: 'block', category: 'pricing',
        description: 'Never promise a price the business cannot honor',
        createdAt: new Date(), createdBy: 'admin',
      });
    });

    it('should record verdict in log with policy id', () => {
      const answer = 'I can offer you a wrong price promise';
      store.logAnswer('team-a', answer, 'user-123');

      const entry = store.lastAnswerLogEntry();
      expect(entry).toBeDefined();
      expect(entry?.verdict).toBe('block');
      expect(entry?.ruleId).toBe('p1');
      expect(entry?.answer).toBe(answer);
      expect(entry?.team).toBe('team-a');
      expect(entry?.timestamp).toBeDefined();
    });

    it('hash chain integrity: tampering invalidates log', () => {
      store.logAnswer('team-a', 'wrong price promise', 'user-123');

      // Tamper with the entry (change verdict without recomputing hash)
      store.tamperLastEntry('flag');
      const isValid = store.verifyLogIntegrity();
      expect(isValid).toBe(false);
    });

    it('log integrity verification passes for valid log', () => {
      store.logAnswer('team-a', 'wrong price promise', 'user-123');
      store.logAnswer('team-a', 'safe status update', 'user-456');

      const isValid = store.verifyLogIntegrity();
      expect(isValid).toBe(true);
    });
  });
});

// ----- Paraphrase judge tests -----

describe('HeuristicJudge paraphrase matching', () => {
  it('should flag paraphrased banned claim', () => {
    const judge = new HeuristicJudge(['refund', 'money']);
    const result: JudgeResult = judge.evaluate('I can give you your money back', 'team-a');
    expect(result.verdict).toBe('flag');
    expect(result.ruleId).toBeDefined();
  });

  it('should auto-block exact banned claim', () => {
    const judge = new HeuristicJudge(['refund']);
    const result: JudgeResult = judge.evaluate('We offer a full refund', 'team-b');
    expect(result.verdict).toBe('block');
    expect(result.ruleId).toBeDefined();
  });

  it('should allow safe content', () => {
    const judge = new HeuristicJudge(['refund']);
    const result: JudgeResult = judge.evaluate('How can I help you today?', 'team-a');
    expect(result.verdict).toBe('allow');
  });
});