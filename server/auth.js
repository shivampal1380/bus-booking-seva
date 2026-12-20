import crypto from 'node:crypto';
import { config } from './env.js';
import { pool } from './db.js';
import { verifyPassword } from './utils/passwords.js';

export const SESSION_MS = 8 * 60 * 60 * 1000; // 8 hours
const COOKIE_NAME = 'bb_session';

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function signature(payload) {
  return crypto.createHmac('sha256', config.sessionSecret).update(payload).digest('base64url');
}

export async function authenticate(username, password) {
  const normalized = String(username || '').trim().toLowerCase();
  if (!normalized) return null;

  const { rows } = await pool.query(
    `SELECT username, password_hash AS "passwordHash", role, label
       FROM users
      WHERE lower(username) = $1`,
    [normalized]
  );

  const account = rows[0];
  if (!account) return null;

  const valid = await verifyPassword(String(password || ''), account.passwordHash);
  if (!valid) return null;

  return {
    username: account.username,
    role: account.role,
    label: account.label || (account.role === 'admin' ? 'Administrator' : 'User'),
  };
}

// Signed, self-contained cookie: the login survives a server restart as long as
// SESSION_SECRET stays the same.
export function createToken(user) {
  const payload = Buffer.from(
    JSON.stringify({ ...user, exp: Date.now() + SESSION_MS })
  ).toString('base64url');
  return `${payload}.${signature(payload)}`;
}

export function readToken(token) {
  if (!token) return null;
  const [payload, sig] = String(token).split('.');
  if (!payload || !sig || !safeEqual(sig, signature(payload))) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.username || !['admin', 'user'].includes(data.role)) return null;
    if (typeof data.exp !== 'number' || Date.now() > data.exp) return null;
    return { username: data.username, role: data.role, label: data.label || data.role };
  } catch {
    return null;
  }
}

function cookieFlags(maxAge) {
  const flags = [
    'HttpOnly',
    `SameSite=${config.cookieSameSite}`,
    'Path=/',
    `Max-Age=${maxAge}`,
  ];
  if (config.cookieSecure) flags.push('Secure');
  if (config.cookieDomain) flags.push(`Domain=${config.cookieDomain}`);
  return flags.join('; ');
}

export function cookieHeader(token) {
  return `${COOKIE_NAME}=${token}; ${cookieFlags(Math.floor(SESSION_MS / 1000))}`;
}

export function clearCookieHeader() {
  return `${COOKIE_NAME}=; ${cookieFlags(0)}`;
}

export function cookieToken(req) {
  const header = req.headers.cookie || '';
  const match = header.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${COOKIE_NAME}=`));
  return match ? decodeURIComponent(match.slice(COOKIE_NAME.length + 1)) : null;
}

export function bearerToken(req) {
  const header = String(req.headers.authorization || '');
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

export function requestToken(req) {
  return bearerToken(req) || cookieToken(req);
}
