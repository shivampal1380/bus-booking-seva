import { pool } from '../db.js';

const COLUMNS = 'event_key AS "eventKey", fare_per_day::float8 AS "farePerDay", updated_at AS "updatedAt"';
const DEFAULT_FARE = 190;

export async function getFareConfig(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT ${COLUMNS} FROM fare_configs WHERE event_key = $1`,
      [req.eventKey]
    );

    if (rows.length) return res.json({ fareConfig: rows[0] });

    const { rows: created } = await pool.query(
      `INSERT INTO fare_configs (event_key, fare_per_day)
       VALUES ($1, $2)
       ON CONFLICT (event_key) DO UPDATE SET event_key = EXCLUDED.event_key
       RETURNING ${COLUMNS}`,
      [req.eventKey, DEFAULT_FARE]
    );

    res.json({ fareConfig: created[0] });
  } catch (err) {
    next(err);
  }
}

export async function updateFareConfig(req, res, next) {
  try {
    const { rows } = await pool.query(
      `INSERT INTO fare_configs (event_key, fare_per_day, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (event_key)
       DO UPDATE SET fare_per_day = EXCLUDED.fare_per_day, updated_at = NOW()
       RETURNING ${COLUMNS}`,
      [req.eventKey, req.fareConfig.farePerDay]
    );

    res.json({ fareConfig: rows[0] });
  } catch (err) {
    next(err);
  }
}
