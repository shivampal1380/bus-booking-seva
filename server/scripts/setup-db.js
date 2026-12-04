import '../env.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../db.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const schemaPath = path.resolve(here, '..', 'schema.sql');
const sql = readFileSync(schemaPath, 'utf8');

try {
  await pool.query(sql);
  console.log('Database schema applied successfully.');
} catch (err) {
  console.error('Failed to apply the schema:', err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
