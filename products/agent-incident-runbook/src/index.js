/**
 * Agent Incident Response Runbook — module entrypoint
 * Re-exports all internal modules for use by tests and the server.
 */

// Module namespaces
import * as dbModule from './db.js';
import * as toolsModule from './tools.js';
import * as ingestModule from './ingest.js';
import * as detectModule from './detect.js';
import * as triageModule from './triage.js';
import * as containModule from './contain.js';
import * as recoverModule from './recover.js';
import * as learnModule from './learn.js';

export { dbModule, toolsModule, ingestModule, detectModule, triageModule, containModule, recoverModule, learnModule };

// db.js
export {
  openDb,
  ingestRun,
  getRuns, getRun, getToolCalls, getIncidents,
  createIncident, updateIncident,
  getKillSwitches, createKillSwitch,
  addCompensatingAction, getCompensatingActions,
  addRegressionFixture, getRegressionFixtures,
  closeDb
} from './db.js';

// tools.js
export {
  REVERSIBILITY_MAP,
  isReversible,
  getToolInfo,
  classifySeverity
} from './tools.js';

// ingest.js
export { ingestTrace, ingestFromArray } from './ingest.js';

// detect.js
export { detect, detectFromTrace } from './detect.js';

// triage.js
export { triage, triageAll } from './triage.js';

// contain.js
export {
  triggerKillSwitch, disableTool, listKillSwitches, checkToolDisabled,
  containsIncidents
} from './contain.js';

// recover.js
export {
  openRecoverDb, listCompensatingActions, markActionVerified,
  stagedCanaryReenable
} from './recover.js';

// learn.js
export {
  promoteToRegressionFixture, listRegressionFixtures, verifyRegressionFixture
} from './learn.js';