import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// Prefer a .env in the project root; also allow one inside server/ as a fallback.
dotenv.config({ path: path.resolve(here, '..', '.env') });
dotenv.config({ path: path.resolve(here, '.env') });

const isProduction = process.env.NODE_ENV === 'production';

// Explicit comma-separated origins are required for cross-site cookies in production.
// Leave empty to reflect any origin (useful for local development / same-origin hosting).
const corsOrigins = (process.env.CORS_ORIGIN || '')
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

// Cross-site cookies (client on Vercel, API on another host) need SameSite=None; Secure.
const cookieSameSite = (process.env.COOKIE_SAMESITE || (isProduction ? 'None' : 'Lax')).trim();
const cookieSecure =
  process.env.COOKIE_SECURE === 'true' ||
  (process.env.COOKIE_SECURE !== 'false' && (isProduction || cookieSameSite === 'None'));

export const config = {
  databaseUrl: process.env.DATABASE_URL || '',
  port: Number(process.env.PORT) || 5000,
  sessionSecret: process.env.SESSION_SECRET || 'bus-booking-dev-secret-change-me',
  adminUsername: process.env.ADMIN_USERNAME || 'admin',
  adminPassword: process.env.ADMIN_PASSWORD || 'admin123',
  userUsername: process.env.USER_USERNAME || 'user',
  userPassword: process.env.USER_PASSWORD || 'user123',
  isProduction,
  corsOrigins,
  cookieSameSite,
  cookieSecure,
  cookieDomain: (process.env.COOKIE_DOMAIN || '').trim(),
  databaseSsl: process.env.DATABASE_SSL, // 'true' | 'false' | unset (use connection string sslmode)
};
