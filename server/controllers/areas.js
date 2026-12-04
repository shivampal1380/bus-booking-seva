import { randomUUID } from 'node:crypto';
import { pool } from '../db.js';

const COLUMNS = 'id, name, created_at AS "createdAt"';

export async function listAreas(req, res, next) {
  try {
    const { rows } = await pool.query(`SELECT ${COLUMNS} FROM areas ORDER BY name ASC`);
    res.json({ areas: rows });
  } catch (err) {
    next(err);
  }
}

export async function createArea(req, res, next) {
  try {
    const { rows } = await pool.query(
      `INSERT INTO areas (id, name) VALUES ($1, $2) RETURNING ${COLUMNS}`,
      [randomUUID(), req.area.name]
    );
    res.status(201).json({ area: rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({
        error: {
          message: 'An area with that name already exists.',
          details: { name: 'Area already exists.' },
        },
      });
    }
    next(err);
  }
}

export async function deleteArea(req, res, next) {
  try {
    const { rowCount } = await pool.query('DELETE FROM areas WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: { message: 'Area not found.' } });
    res.json({ id: req.params.id });
  } catch (err) {
    next(err);
  }
}
