import { createHash } from 'node:crypto';
import { pool } from './db.js';
import schemaSql from './schema.js';
import { ensureDefaultUsers } from './controllers/users.js';

// Hash of the generated schema SQL. It changes automatically whenever
// schema.sql changes, so the full (locking) DDL pass only runs when needed.
const SCHEMA_HASH = createHash('sha256').update(schemaSql).digest('hex');

let bootstrapPromise;

async function runBootstrap() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    // Serialize bootstraps across instances (deploys, cold starts).
    await client.query('SELECT pg_advisory_xact_lock(727001)');

    // Cheap no-op once the marker table exists.
    await client.query(
      `CREATE TABLE IF NOT EXISTS app_meta (
         key        VARCHAR(60) PRIMARY KEY,
         value      TEXT NOT NULL,
         updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
       )`
    );

    const { rows } = await client.query(
      `SELECT value FROM app_meta WHERE key = 'schema_hash'`
    );

    if (rows[0]?.value !== SCHEMA_HASH) {
      await client.query(schemaSql);
      await client.query(
        `INSERT INTO app_meta (key, value, updated_at)
         VALUES ('schema_hash', $1, NOW())
         ON CONFLICT (key) DO UPDATE
           SET value = EXCLUDED.value, updated_at = NOW()`,
        [SCHEMA_HASH]
      );
    }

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
