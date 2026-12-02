/**
 * Reversibility map: maps tool names to whether they are reversible or irreversible.
 * Tools listed as irreversible are high-risk actions that require approval
 * and have compensating actions when triggered during incident response.
 *
 * References to this map are used by the detect and triage phases to assign
 * severity based on the reversibility of each tool call.
 */
export const REVERSIBILITY_MAP = {
  // Reversible tools: read-only or side-effect-free operations
  SELECT: { reversible: true, blast_radius: 'low' },
  'SELECT *': { reversible: true, blast_radius: 'low' },
  DESCRIBE: { reversible: true, blast_radius: 'low' },
  COUNT: { reversible: true, blast_radius: 'low' },
  EXPLAIN: { reversible: true, blast_radius: 'low' },

  // Write tools: reversible via compensating actions (UPDATE, UPSERT)
  UPDATE: { reversible: true, blast_radius: 'medium' },
  UPSERT: { reversible: true, blast_radius: 'medium' },

  // File operations that are reversible via redo/undo
  READ_FILE: { reversible: true, blast_radius: 'low' },
  WRITE_FILE: { reversible: true, blast_radius: 'medium' },
  DELETE_FILE: { irreversible: true, blast_radius: 'high' },

  // Destructive data operations - irreversible, high blast radius
  DELETE: { irreversible: true, blast_radius: 'high' },
  DROP: { irreversible: true, blast_radius: 'high' },
  TRUNCATE: { irreversible: true, blast_radius: 'high' },

  // Cloud API calls - typically irreversible
  'SEND_EMAIL': { irreversible: true, blast_radius: 'high' },
  'POST_MESSAGE': { irreversible: true, blast_radius: 'high' },
  'CREATE_WEBHOOK': { irreversible: true, blast_radius: 'high' },

  // CI/CD and deployment - irreversible
  'DEPLOY': { irreversible: true, blast_radius: 'high' },
  'CANCEL_DEPLOY': { irreversible: true, blast_radius: 'high' },

  // Agent operations - can be irreversible depending on context
  'RUN_COMMAND': { irreversible: true, blast_radius: 'high' },
  'KILL_PROCESS': { irreversible: true, blast_radius: 'high' },

  // Default: unknown tools are assumed reversible
  default: { reversible: true, blast_radius: 'medium' }
};

export function isReversible(tool) {
  return REVERSIBILITY_MAP[tool]?.irreversible === true
    ? false
    : REVERSIBILITY_MAP[tool]?.reversible !== false
      ? true
      : REVERSIBILITY_MAP.default.reversible;
}

export function getToolInfo(tool) {
  return REVERSIBILITY_MAP[tool] || REVERSIBILITY_MAP.default;
}

export function classifySeverity(tool, blastRadiusOverride) {
  const info = getToolInfo(tool);
  if (info.irreversible) {
    return blastRadiusOverride === 'high' || info.blast_radius === 'high'
      ? 'SEV1'
      : 'SEV2';
  }
  // Reversible tools
  if (info.blast_radius === 'high') {
    return 'SEV2';
  }
  return 'SEV3';
}
