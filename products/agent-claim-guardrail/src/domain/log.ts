// Immutable answer log with hash chain integrity.

import type { AnswerLogEntry, Verdict } from './types.js';

import { createHash } from 'crypto';

/** Generate a short unique entry ID. */
export function generateEntryId(): string {
  return `entry-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Hash a string using SHA-256 (hex digest). */
export function hashString(input: string): string {
  return createHash('sha256').update(input).digest('hex');
}

/** Build the canonical string used to hash an answer log entry. */
export function hashEntry(
  id: string,
  previousHash: string,
  answer: string,
  verdict: Verdict,
  ruleId: string | null,
  submittedBy: string,
  timestamp: Date,
): string {
  return [
    id,
    previousHash,
    answer,
    verdict,
    ruleId ?? '',
    submittedBy,
    timestamp.toISOString(),
  ].join('|');
}

/**
 * Append an answer to the immutable log and return the new entry.
 * The entry is hash-chained to the previous entry.
 */
export function appendAnswerLog(
  log: AnswerLogEntry[],
  team: string,
  answer: string,
  verdict: Verdict,
  ruleId: string | null,
  submittedBy: string,
): AnswerLogEntry {
  const previousHash = log.length === 0 ? '0' : log[log.length - 1].hash;
  const id = generateEntryId();
  const timestamp = new Date();
  const hash = hashString(
    hashEntry(id, previousHash, answer, verdict, ruleId, submittedBy, timestamp),
  );

  const entry: AnswerLogEntry = {
    id,
    team,
    answer,
    verdict,
    ruleId,
    submittedBy,
    timestamp,
    hash,
    previousHash,
  };

  log.push(entry);
  return entry;
}

/** Verify the integrity of the entire answer log (hash chain). */
export function verifyLogIntegrity(log: AnswerLogEntry[]): boolean {
  let previousHash = '0';
  for (const entry of log) {
    const expectedHash = hashString(
      hashEntry(
        entry.id,
        entry.previousHash,
        entry.answer,
        entry.verdict,
        entry.ruleId,
        entry.submittedBy,
        entry.timestamp,
      ),
    );
    if (entry.hash !== expectedHash) return false;
    if (entry.previousHash !== previousHash) return false;
    previousHash = entry.hash;
  }
  return true;
}
