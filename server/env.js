import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

// Prefer a .env in the project root; also allow one inside server/ as a fallback.
dotenv.config({ path: path.resolve(here, '..', '.env') });
dotenv.config({ path: path.resolve(here, '.env') });

export const config = {
  databaseUrl: process.env.DATABASE_URL || '',
  port: Number(process.env.PORT) || 5000,
  sessionSecret: process.env.SESSION_SECRET || 'bus-booking-dev-secret-change-me',
  adminUsername: process.env.ADMIN_USERNAME || 'admin',
  adminPassword: process.env.ADMIN_PASSWORD || 'admin123',
  userUsername: process.env.USER_USERNAME || 'user',
  userPassword: process.env.USER_PASSWORD || 'user123',
};
