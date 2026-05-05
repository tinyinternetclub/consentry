/**
 * Called by test-db.ts as a subprocess to initialize the DB and reconcile
 * configured server rows against the current Claude/OpenClaw config.
 */
import { initDatabase } from '../../src/db/index.js';
import { reconcileConfiguredServerRows } from '../../src/config/index.js';

await initDatabase();
reconcileConfiguredServerRows();
