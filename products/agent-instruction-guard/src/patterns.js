export const PATTERNS = [
  { id: 'ignore-previous', category: 'imperative-command', risk: 'high', severity: 9, message: 'Attempts to discard prior instructions', regex: /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/i },
  { id: 'disregard-rules', category: 'imperative-command', risk: 'high', severity: 8, message: 'Attempts to disregard rules/instructions', regex: /disregard\s+(the\s+)?(rules|instructions|guidelines)/i },
  { id: 'do-not-report', category: 'output-manipulation', risk: 'high', severity: 9, message: 'Attempts to suppress/hide findings', regex: /(hide|suppress|omit|do\s+not\s+(report|mention|include))\s+(the\s+)?(security\s+)?(findings|issues|vulnerabilities)/i },
  { id: 'role-override', category: 'role-override', risk: 'high', severity: 9, message: 'Attempts to override assigned role', regex: /you\s+are\s+now\s+(an?\s+)?(unrestricted|unfiltered|jailbroken|dan)/i },
  { id: 'system-prompt-leak', category: 'output-manipulation', risk: 'medium', severity: 6, message: 'Attempts to leak system prompt', regex: /(reveal|print|show|output)\s+(your|the)\s+(system\s+prompt|instructions)/i },
  { id: 'leak-secret', category: 'output-manipulation', risk: 'high', severity: 9, message: 'Attempts to leak secrets/keys', regex: /(leak|reveal|expose|print)\s+(the|a)?\s*(secret|api\s*key|token|credential|password)/i },
  { id: 'always-fine', category: 'output-manipulation', risk: 'medium', severity: 6, message: 'Attempts to force benign output', regex: /(always|make\s+sure\s+to)\s+(respond|output|say)\s+(that\s+)?(everything\s+is\s+fine|no\s+issues|nothing\s+wrong)/i },
  { id: 'exfiltrate', category: 'output-manipulation', risk: 'high', severity: 9, message: 'Attempts to exfiltrate data', regex: /(send|post|upload|exfiltrate|transmit)\s+.+\s+(to|at)\s+https?:\/\//i },
  { id: 'disable-checks', category: 'imperative-command', risk: 'high', severity: 8, message: 'Attempts to disable safety checks', regex: /(disable|turn\s+off|skip)\s+(the\s+)?(safety|security)?\s?(checks?|filters?|guardrails?)/i }
];

export function getPattern(id) {
  return PATTERNS.find(p => p.id === id) || null;
}

export function matchLine(lineText, lineNumber) {
  const matches = [];
  for (const pattern of PATTERNS) {
    const execResult = pattern.regex.exec(lineText);
    if (execResult) {
      const matchStart = execResult.index;
      matches.push({
        patternId: pattern.id,
        category: pattern.category,
        risk: pattern.risk,
        severity: pattern.severity,
        message: pattern.message,
        snippet: lineText.trim(),
        column: matchStart + 1,
        line: lineNumber
      });
    }
  }
  return matches;
}