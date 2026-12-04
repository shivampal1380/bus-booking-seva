import '../env.js';
import schemaSql from '../schema.js';
import { pool } from '../db.js';

try {
  await pool.query(schemaSql);
  console.log('Database schema applied successfully.');
} catch (err) {
  console.error('Failed to apply the schema:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
