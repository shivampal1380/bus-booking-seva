import { randomUUID } from 'node:crypto';
import { pool } from '../db.js';

const COLUMNS = 'id, name, event_key AS "eventKey", created_at AS "createdAt"';

export async function listAreas(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT ${COLUMNS} FROM areas WHERE event_key = $1 ORDER BY name ASC`,
      [req.eventKey]
    );
    res.json({ areas: rows, eventKey: req.eventKey });
  } catch (err) {
    next(err);
  }
}

export async function createArea(req, res, next) {
  try {
    const { rows } = await pool.query(
      `INSERT INTO areas (id, name, event_key) VALUES ($1, $2, $3) RETURNING ${COLUMNS}`,
      [randomUUID(), req.area.name, req.eventKey]
    );
    res.status(201).json({ area: rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({
        error: {
          message: 'An area with that name already exists for this event.',
          details: { name: 'Area already exists for this event.' },
        },
      });
    }
    next(err);
  }
}

export async function deleteArea(req, res, next) {
  try {
    const { rowCount } = await pool.query(
      'DELETE FROM areas WHERE id = $1 AND event_key = $2',
      [req.params.id, req.eventKey]
    );
    if (!rowCount) return res.status(404).json({ error: { message: 'Area not found.' } });
    res.json({ id: req.params.id });
  } catch (err) {
    next(err);
  }
}
