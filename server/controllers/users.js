import { randomUUID } from 'node:crypto';
import { pool } from '../db.js';
import { config } from '../env.js';
import { hashPassword } from '../utils/passwords.js';

const COLUMNS = 'id, username, role, label, created_at AS "createdAt"';

export async function listUsers(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT ${COLUMNS} FROM users ORDER BY role ASC, username ASC`
    );
    res.json({ users: rows });
  } catch (err) {
    next(err);
  }
}

export async function createUser(req, res, next) {
  try {
    const { username, password, role, label } = req.userInput;
    const passwordHash = await hashPassword(password);

    const { rows } = await pool.query(
      `INSERT INTO users (id, username, password_hash, role, label)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING ${COLUMNS}`,
      [randomUUID(), username, passwordHash, role, label]
    );

    res.status(201).json({ user: rows[0] });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({
        error: {
          message: 'That username is already taken.',
          details: { username: 'Username already exists.' },
        },
      });
    }
    next(err);
  }
}

export async function deleteUser(req, res, next) {
  try {
    const { rows } = await pool.query(
      'SELECT id, username, role FROM users WHERE id = $1',
      [req.params.id]
    );

    if (!rows.length) {
      return res.status(404).json({ error: { message: 'User not found.' } });
    }

    const target = rows[0];
    if (String(target.username).toLowerCase() === String(req.user.username).toLowerCase()) {
      return res.status(400).json({
        error: { message: 'You cannot delete the account you are signed in with.' },
      });
    }

    if (target.role === 'admin') {
      const { rows: admins } = await pool.query(
        "SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin'"
      );
      if (admins[0].count <= 1) {
        return res.status(400).json({
          error: { message: 'Keep at least one administrator account.' },
        });
      }
    }

    await pool.query('DELETE FROM users WHERE id = $1', [target.id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
}

// Seeds the env-defined admin and user accounts the first time the app starts.
export async function ensureDefaultUsers() {
  const { rows } = await pool.query('SELECT COUNT(*)::int AS count FROM users');
  if (rows[0].count > 0) return;

  const defaults = [
    [config.adminUsername, config.adminPassword, 'admin', 'Administrator'],
    [config.userUsername, config.userPassword, 'user', 'User'],
  ];

  for (const [username, password, role, label] of defaults) {
    const passwordHash = await hashPassword(password);
    await pool.query(
      `INSERT INTO users (id, username, password_hash, role, label)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (username) DO NOTHING`,
      [randomUUID(), username, passwordHash, role, label]
    );
  }
}
