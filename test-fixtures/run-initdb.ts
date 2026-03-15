/**
 * Called by test-db.ts as a subprocess to initialize the DB at CONSENTRY_DB_PATH.
 * CONSENTRY_DB_PATH must be set in the environment before invoking this script.
 */
import { initDb } from '../src/db/index.js';
initDb();
