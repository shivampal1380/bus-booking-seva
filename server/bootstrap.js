import { pool } from './db.js';
import schemaSql from './schema.js';
import { ensureDefaultUsers } from './controllers/users.js';

// The schema file is idempotent, so it is safe to apply on every cold start.
// An advisory lock prevents two instances from racing during a deploy.
let bootstrapPromise;

async function runBootstrap() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(727001)');
    await client.query(schemaSql);
    await client.query('COMMIT');
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback failures; the original error is more useful.
    }
    throw err;
  } finally {
    client.release();
  }

  await ensureDefaultUsers();
}

export function ensureDatabase() {
  if (!bootstrapPromise) {
    bootstrapPromise = runBootstrap().catch((err) => {
      // Allow a later request to retry after a transient database failure.
      bootstrapPromise = null;
      throw err;
    });
  }
  return bootstrapPromise;
}
