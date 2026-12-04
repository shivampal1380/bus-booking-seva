import pg from 'pg';
import { config } from './env.js';

if (!config.databaseUrl) {
  throw new Error(
    'DATABASE_URL is not set. Copy .env.example to .env in the project root and set your PostgreSQL connection string.'
  );
}

// Most hosted Postgres providers require TLS. `sslmode=require` in DATABASE_URL
// is respected automatically; DATABASE_SSL=true forces it for providers that
// need an explicit `ssl` option.
const ssl =
  config.databaseSsl === 'true'
    ? { rejectUnauthorized: false }
    : config.databaseSsl === 'false'
      ? false
      : undefined;

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  ...(ssl === undefined ? {} : { ssl }),
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err);
});

export function toDateOnly(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string') return value.slice(0, 10);
  if (value instanceof Date) {
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return String(value).slice(0, 10);
}

export function mapRow(row) {
  if (!row) return row;
  return {
    ...row,
    fareAmount: row.fareAmount === null || row.fareAmount === undefined ? null : Number(row.fareAmount),
    dateOfJourney: toDateOnly(row.dateOfJourney),
    paymentDate: toDateOnly(row.paymentDate),
    journeyDates: Array.isArray(row.journeyDates) ? row.journeyDates.map(toDateOnly) : [],
    matchingDates: Array.isArray(row.matchingDates) ? row.matchingDates.map(toDateOnly) : [],
    dateFares: Array.isArray(row.dateFares)
      ? row.dateFares.map((fare) => ({
          ...fare,
          date: toDateOnly(fare.date),
          fareAmount: fare.fareAmount === null || fare.fareAmount === undefined ? null : Number(fare.fareAmount),
          paymentDate: toDateOnly(fare.paymentDate),
        }))
      : [],
  };
}
