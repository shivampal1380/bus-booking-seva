import './env.js';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './env.js';
import { pool } from './db.js';
import authRoutes from './routes/auth.js';
import passengerRoutes from './routes/passengers.js';
import areaRoutes from './routes/areas.js';
import fareRoutes from './routes/fares.js';
import userRoutes from './routes/users.js';
import { ensureDatabase } from './bootstrap.js';
import { attachUser, requireAuth, requireAdmin } from './middleware/auth.js';
import { notFoundHandler, errorHandler } from './middleware/errorHandler.js';

const app = express();
const here = path.dirname(fileURLToPath(import.meta.url));

// Allow only the configured frontend origin(s) when CORS_ORIGIN is set.
// Wildcards are supported (e.g. https://*.vercel.app) for preview deployments.
const isAllowedOrigin = (origin) =>
  config.corsOrigins.some((allowed) => {
    if (allowed === '*') return true;
    if (allowed.includes('*')) {
      const pattern = allowed.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
      return new RegExp(`^${pattern}$`).test(origin);
    }
    return allowed === origin;
  });

app.use(
  cors({
    // No Origin header: same-origin/non-browser clients are always allowed.
    origin: (origin, callback) =>
      callback(null, !origin || !config.corsOrigins.length || isAllowedOrigin(origin)),
    credentials: true,
    // Cache preflight (POST/PUT/DELETE) results so browsers skip them for a day.
    maxAge: 86400,
  })
);

// Reject disallowed browser origins explicitly instead of just omitting headers.
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && config.corsOrigins.length && !isAllowedOrigin(origin)) {
    return res.status(403).json({ error: { message: 'Origin not allowed by CORS' } });
  }
  next();
});

app.use(express.json({ limit: '1mb' }));
app.use(attachUser);

app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', database: 'connected' });
  } catch (err) {
    res.status(503).json({ status: 'error', database: 'disconnected' });
  }
});

// TEMP diagnostic: report the database host region to admins (removed after use).
app.get('/api/debug/db-region', requireAuth, requireAdmin, (req, res) => {
  let host = null;
  try {
    host = new URL(config.databaseUrl).hostname;
  } catch {
    host = null;
  }
  const region = host?.match(/([a-z]{2}-[a-z]+-\d)/)?.[1] || null;
  res.json({ host, region });
});

// Apply the idempotent schema and seed accounts on the first request.
// Cached after success, so this is a no-op for warm instances.
app.use(async (req, res, next) => {
  try {
    await ensureDatabase();
    next();
  } catch (err) {
    next(err);
  }
});

app.use('/api/auth', authRoutes);
app.use('/api/passengers', requireAuth, passengerRoutes);
app.use('/api/areas', requireAuth, areaRoutes);
app.use('/api/fare-config', requireAuth, fareRoutes);
app.use('/api/users', requireAuth, userRoutes);
app.use('/api', notFoundHandler);

const clientDist = path.resolve(here, '..', 'client', 'dist');
if (existsSync(clientDist)) {
  const clientAssets = path.join(clientDist, 'assets');

  // Hashed assets never change, so they can be cached for a long time.
  app.use('/assets', express.static(clientAssets, { immutable: true, maxAge: '1y' }));

  app.use(
    express.static(clientDist, {
      setHeaders(res, filePath) {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-store, must-revalidate');
        }
      },
    })
  );

  // A missing asset must not fall through to index.html, otherwise the
  // browser receives HTML where it expects JavaScript and renders nothing.
  app.get('/assets/*', (req, res) => res.status(404).type('text/plain').send('Asset not found'));

  // index.html must always be revalidated so new builds are picked up.
  app.get('*', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, must-revalidate');
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

app.use(errorHandler);

try {
  await ensureDatabase();
} catch (err) {
  console.error('Unable to prepare the database:', err.message);
}

app.listen(config.port, () => {
  console.log(`Bus Booking API listening on http://localhost:${config.port}`);
});
