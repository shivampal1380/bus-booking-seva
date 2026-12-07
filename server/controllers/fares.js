import { pool } from '../db.js';

const COLUMNS = `event_key AS "eventKey",
  fare_per_day::float8 AS "farePerDay",
  stay_fare::float8 AS "stayFare",
  updated_at AS "updatedAt"`;
const DEFAULT_FARE = 190;
const DEFAULT_STAY_FARE = 180;

export async function getFareConfig(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT ${COLUMNS} FROM fare_configs WHERE event_key = $1`,
      [req.eventKey]
    );

    if (rows.length) return res.json({ fareConfig: rows[0] });

    const { rows: created } = await pool.query(
      `INSERT INTO fare_configs (event_key, fare_per_day, stay_fare)
       VALUES ($1, $2, $3)
       ON CONFLICT (event_key) DO UPDATE SET event_key = EXCLUDED.event_key
       RETURNING ${COLUMNS}`,
      [req.eventKey, DEFAULT_FARE, DEFAULT_STAY_FARE]
    );

    res.json({ fareConfig: created[0] });
  } catch (err) {
    next(err);
  }
}

export async function updateFareConfig(req, res, next) {
  try {
    const stayFare = req.fareConfig.stayFare;
    const { rows } = await pool.query(
      `INSERT INTO fare_configs (event_key, fare_per_day, stay_fare, updated_at)
       VALUES ($1, $2, COALESCE($3::numeric, $4::numeric), NOW())
       ON CONFLICT (event_key)
       DO UPDATE SET fare_per_day = EXCLUDED.fare_per_day,
                     stay_fare = COALESCE($3::numeric, fare_configs.stay_fare),
                     updated_at = NOW()
       RETURNING ${COLUMNS}`,
      [req.eventKey, req.fareConfig.farePerDay, stayFare, DEFAULT_STAY_FARE]
    );

    res.json({ fareConfig: rows[0] });
  } catch (err) {
    next(err);
  }
}
