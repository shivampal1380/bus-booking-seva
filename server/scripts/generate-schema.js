import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const sqlPath = path.join(root, 'server', 'schema.sql');
const outPath = path.join(root, 'server', 'schema.js');

const sql = readFileSync(sqlPath, 'utf8');
const content =
  '// Generated from schema.sql. Run `npm run schema:build` after editing the SQL.\n' +
  `export default ${JSON.stringify(sql)};\n`;

writeFileSync(outPath, content);
console.log(`Wrote ${path.relative(root, outPath)} (${sql.length} chars)`);
