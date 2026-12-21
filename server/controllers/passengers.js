import { randomUUID } from 'node:crypto';
import { pool, mapRow } from '../db.js';

const COLUMNS = `
  p.id, p.name, p.gender, p.passenger_type AS "passengerType", p.contact, p.area,
  p.journey_mode AS "journeyMode", p.journey AS "journey", p.event_key AS "eventKey",
  p.fare_status AS "fareStatus",
  p.fare_amount AS "fareAmount",
  p.payment_date AS "paymentDate",
  p.transaction_id AS "transactionId",
  p.remarks AS "remarks",
  p.created_at AS "createdAt",
  p.updated_at AS "updatedAt"
`;

const DATE_FARES_SQL = `
    COALESCE(
      (SELECT json_agg(json_build_object(
         'date', f.journey_date,
         'journey', f.journey,
         'fareStatus', f.fare_status,
         'fareAmount', f.fare_amount,
         'paymentDate', f.payment_date,
         'transactionId', f.transaction_id
       ) ORDER BY f.journey_date)
         FROM passenger_date_fares f WHERE f.passenger_id = p.id),
      '[]'::json
    ) AS "dateFares"
`;

const SELECT_SQL = `
  SELECT ${COLUMNS},
    COALESCE(
      (SELECT json_agg(d.journey_date ORDER BY d.sequence)
         FROM passenger_journey_dates d WHERE d.passenger_id = p.id),
      '[]'::json
    ) AS "journeyDates",
${DATE_FARES_SQL}
  FROM passengers p
`;

const REPORT_SELECT_SQL = `
  SELECT ${COLUMNS},
    COALESCE(
      (SELECT json_agg(d.journey_date ORDER BY d.sequence)
         FROM passenger_journey_dates d WHERE d.passenger_id = p.id),
      '[]'::json
    ) AS "journeyDates",
    COALESCE(
      (SELECT json_agg(d.journey_date ORDER BY d.journey_date)
         FROM passenger_journey_dates d
        WHERE d.passenger_id = p.id AND d.journey_date BETWEEN $1 AND $2),
      '[]'::json
    ) AS "matchingDates",
${DATE_FARES_SQL}
  FROM passengers p
  WHERE p.event_key = $3
    AND EXISTS (
      SELECT 1 FROM passenger_journey_dates d
       WHERE d.passenger_id = p.id AND d.journey_date BETWEEN $1 AND $2
    )
  ORDER BY (
    SELECT MIN(d.journey_date) FROM passenger_journey_dates d
     WHERE d.passenger_id = p.id AND d.journey_date BETWEEN $1 AND $2
  ), p.name
`;

const PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;

function encodeCursor(row) {
  return Buffer.from(
    JSON.stringify({ createdAt: new Date(row.createdAt).toISOString(), id: row.id })
  ).toString('base64url');
}

function parseCursor(value) {
  try {
    const data = JSON.parse(Buffer.from(String(value), 'base64url').toString('utf8'));
    if (!data || typeof data.createdAt !== 'string' || typeof data.id !== 'string') return null;
    if (Number.isNaN(Date.parse(data.createdAt))) return null;
    return { createdAt: data.createdAt, id: data.id };
  } catch {
    return null;
  }
}

const INSERT_SQL = `
  INSERT INTO passengers
    (id, name, gender, passenger_type, contact, area, journey_mode, journey, event_key,
     fare_status, fare_amount, payment_date, transaction_id, remarks)
  VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
`;

const UPDATE_SQL = `
  UPDATE passengers
     SET name = $2, gender = $3, passenger_type = $4, contact = $5, area = $6,
         journey_mode = $7, journey = $8, event_key = $9, fare_status = $10,
         fare_amount = $11, payment_date = $12, transaction_id = $13,
         remarks = $14, updated_at = NOW()
   WHERE id = $1
  RETURNING id
`;

async function fetchOne(id, runner = pool) {
  const { rows } = await runner.query(`${SELECT_SQL} WHERE p.id = $1`, [id]);
  return rows[0] ? mapRow(rows[0]) : null;
}

async function saveDates(runner, passengerId, dates) {
  await runner.query('DELETE FROM passenger_journey_dates WHERE passenger_id = $1', [passengerId]);
  for (const [index, date] of dates.entries()) {
    await runner.query(
      'INSERT INTO passenger_journey_dates (passenger_id, journey_date, sequence) VALUES ($1, $2, $3)',
      [passengerId, date, index + 1]
    );
  }
}

async function saveDateFares(runner, passengerId, fares) {
  await runner.query('DELETE FROM passenger_date_fares WHERE passenger_id = $1', [passengerId]);
  for (const fare of fares || []) {
    await runner.query(
      `INSERT INTO passenger_date_fares
         (passenger_id, journey_date, journey, fare_status, fare_amount, payment_date, transaction_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [passengerId, fare.date, fare.journey || 'Ground', fare.fareStatus, fare.fareAmount, fare.paymentDate, fare.transactionId]
    );
  }
}

function formatJourneyDate(value) {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function duplicateJourneyError(name, dates) {
  const labels = dates.map(formatJourneyDate).join(', ');
  const error = new Error(
    `${name} already has a journey on ${labels}. Edit the existing passenger instead of adding a duplicate.`
  );
  error.status = 409;
  error.details = {
    journeyDates: `This passenger already has a journey on ${labels}.`,
  };
  return error;
}

async function getJourneyDates(runner, passengerId) {
  const { rows } = await runner.query(
    `SELECT to_char(journey_date, 'YYYY-MM-DD') AS "journeyDate"
       FROM passenger_journey_dates
      WHERE passenger_id = $1`,
    [passengerId]
  );
  return rows.map((row) => row.journeyDate);
}

async function assertNoDuplicateJourneyDates(runner, passenger, excludeId = null, existingDates = []) {
  const dates = passenger.journeyDates || [];
  if (!dates.length) return;

  // Serialize concurrent saves for the same passenger identity within an event.
  await runner.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
    `${passenger.eventKey}|${passenger.name.toLowerCase()}|${passenger.contact}`,
  ]);

  const { rows } = await runner.query(
    `SELECT DISTINCT to_char(d.journey_date, 'YYYY-MM-DD') AS "journeyDate"
       FROM passengers p
       JOIN passenger_journey_dates d ON d.passenger_id = p.id
      WHERE p.event_key = $1
        AND lower(p.name) = lower($2)
        AND p.contact = $3
        AND d.journey_date = ANY($4::date[])
        AND ($5::uuid IS NULL OR p.id <> $5)
      ORDER BY "journeyDate"`,
    [passenger.eventKey, passenger.name, passenger.contact, dates, excludeId]
  );

  // Existing overlaps are left editable so old duplicate test data can be repaired.
  const allowed = new Set(existingDates);
  const conflicts = rows
    .map((row) => row.journeyDate)
    .filter((date) => !allowed.has(date));

  if (conflicts.length) {
    throw duplicateJourneyError(passenger.name, conflicts);
  }
}

function passengerValues(passenger) {
  return [
    passenger.name,
    passenger.gender,
    passenger.passengerType,
    passenger.contact,
    passenger.area,
    passenger.journeyMode,
    passenger.journey || 'Ground',
    passenger.eventKey,
    passenger.fareStatus,
    passenger.fareAmount,
    passenger.paymentDate,
    passenger.transactionId,
    passenger.remarks || '',
  ];
}

async function insertPassenger(runner, passenger) {
  await assertNoDuplicateJourneyDates(runner, passenger);
  const id = randomUUID();
  await runner.query(INSERT_SQL, [id, ...passengerValues(passenger)]);
  await saveDates(runner, id, passenger.journeyDates);
  await saveDateFares(runner, id, passenger.dateFares);
  return fetchOne(id, runner);
}

export async function listPassengers(req, res, next) {
  try {
    const eventKey = req.eventKey || 'advance-sewa';
    const requestedLimit = Number.parseInt(req.query.limit, 10);
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(requestedLimit, 1), MAX_PAGE_SIZE)
      : PAGE_SIZE;

    const rawCursor = req.query.cursor;
    const cursor = rawCursor ? parseCursor(rawCursor) : null;
    if (rawCursor && !cursor) {
      return res.status(400).json({ error: { message: 'Invalid pagination cursor.' } });
    }

    const params = [eventKey];
    let where = 'p.event_key = $1';

    if (cursor) {
      params.push(cursor.createdAt, cursor.id);
      where += ' AND (p.created_at, p.id) < ($2, $3)';
    }

    params.push(limit + 1);
    const pageQuery = pool.query(
      `${SELECT_SQL} WHERE ${where} ORDER BY p.created_at DESC, p.id DESC LIMIT $${params.length}`,
      params
    );

    // The total is only needed on the first page; run it alongside the page query.
    const countQuery = cursor
      ? null
      : pool.query(
          'SELECT COUNT(*)::int AS count FROM passengers WHERE event_key = $1',
          [eventKey]
        );

    const [{ rows }, counted] = await Promise.all([pageQuery, countQuery]);

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const nextCursor = hasMore && page.length ? encodeCursor(page[page.length - 1]) : null;
    const total = counted ? counted.rows[0].count : undefined;

    res.json({
      passengers: page.map(mapRow),
      eventKey,
      nextCursor,
      ...(total === undefined ? {} : { total }),
    });
  } catch (err) {
    next(err);
  }
}

export async function listPassengersByDate(req, res, next) {
  try {
    const { from, to } = req.dateRange;
    const eventKey = req.eventKey || 'advance-sewa';
    const { rows } = await pool.query(REPORT_SELECT_SQL, [from, to, eventKey]);
    res.json({ passengers: rows.map(mapRow), from, to, eventKey });
  } catch (err) {
    next(err);
  }
}

export async function listAllPassengers(req, res, next) {
  try {
    const eventKey = req.eventKey || 'advance-sewa';
    const { rows } = await pool.query(
      `${SELECT_SQL} WHERE p.event_key = $1 ORDER BY (
         SELECT MIN(d.journey_date) FROM passenger_journey_dates d
          WHERE d.passenger_id = p.id
       ), p.name`,
      [eventKey]
    );

    // Reports render one row per journey date, so use every saved date here.
    const passengers = rows.map(mapRow).map((passenger) => ({
      ...passenger,
      matchingDates: passenger.journeyDates || [],
    }));

    res.json({ passengers, eventKey });
  } catch (err) {
    next(err);
  }
}

export async function getRegistrationStats(req, res, next) {
  try {
    const eventKey = req.eventKey || 'advance-sewa';
    const [byDate, passengerCount, byMode] = await Promise.all([
      pool.query(
        `SELECT
           to_char(d.journey_date, 'YYYY-MM-DD') AS date,
           COUNT(DISTINCT d.passenger_id)::int AS total,
           COUNT(DISTINCT d.passenger_id) FILTER (WHERE p.journey_mode = 'Stay')::int AS stay,
           COUNT(DISTINCT d.passenger_id) FILTER (WHERE p.passenger_type = 'Satsang')::int AS satsang,
           COUNT(DISTINCT d.passenger_id) FILTER (WHERE p.passenger_type = 'Sewadal')::int AS sewadal,
           COUNT(DISTINCT d.passenger_id) FILTER (WHERE p.gender = 'Male')::int AS male,
           COUNT(DISTINCT d.passenger_id) FILTER (WHERE p.gender = 'Female')::int AS female
         FROM passenger_journey_dates d
         JOIN passengers p ON p.id = d.passenger_id
        WHERE p.event_key = $1
        GROUP BY d.journey_date
        ORDER BY d.journey_date`,
        [eventKey]
      ),
      pool.query('SELECT COUNT(*)::int AS count FROM passengers WHERE event_key = $1', [eventKey]),
      pool.query(
        `SELECT journey_mode AS mode, COUNT(*)::int AS count
           FROM passengers
          WHERE event_key = $1
          GROUP BY journey_mode`,
        [eventKey]
      ),
    ]);

    const dates = byDate.rows.map((row) => ({
      date: row.date,
      total: Number(row.total) || 0,
      stay: Number(row.stay) || 0,
      satsang: Number(row.satsang) || 0,
      sewadal: Number(row.sewadal) || 0,
      male: Number(row.male) || 0,
      female: Number(row.female) || 0,
    }));

    const modes = byMode.rows.map((row) => ({
      mode: row.mode,
      count: Number(row.count) || 0,
    }));
    const stayJourneys = modes.find((row) => row.mode === 'Stay')?.count ?? 0;

    const registrations = dates.reduce((sum, row) => sum + row.total, 0);
    const peak = dates.reduce(
      (best, row) => (!best || row.total > best.total ? row : best),
      null
    );

    res.json({
      eventKey,
      dates,
      modes,
      totals: {
        passengers: passengerCount.rows[0]?.count ?? 0,
        stayJourneys,
        dates: dates.length,
        registrations,
        peakDate: peak?.date ?? null,
        peakCount: peak?.total ?? 0,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getPassenger(req, res, next) {
  try {
    const passenger = await fetchOne(req.params.id);
    if (!passenger) return res.status(404).json({ error: { message: 'Passenger not found.' } });
    res.json({ passenger });
  } catch (err) {
    next(err);
  }
}

export async function createPassenger(req, res, next) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const passenger = await insertPassenger(client, req.passenger);
    await client.query('COMMIT');
    res.status(201).json({ passenger });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
}

export async function createPassengersBatch(req, res, next) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const created = [];
    for (const [index, passenger] of req.passengers.entries()) {
      try {
        created.push(await insertPassenger(client, passenger));
      } catch (err) {
        if (err.status === 409 && err.details) {
          err.details = { [index]: err.details };
        }
        throw err;
      }
    }
    await client.query('COMMIT');
    res.status(201).json({ passengers: created });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
}

export async function updatePassenger(req, res, next) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const currentDates = await getJourneyDates(client, req.params.id);
    await assertNoDuplicateJourneyDates(client, req.passenger, req.params.id, currentDates);
    const { rowCount } = await client.query(UPDATE_SQL, [req.params.id, ...passengerValues(req.passenger)]);
    if (!rowCount) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: { message: 'Passenger not found.' } });
    }
    await saveDates(client, req.params.id, req.passenger.journeyDates);
    await saveDateFares(client, req.params.id, req.passenger.dateFares);
    await client.query('COMMIT');
    res.json({ passenger: await fetchOne(req.params.id) });
  } catch (err) {
    await client.query('ROLLBACK');
    next(err);
  } finally {
    client.release();
  }
}

export async function deletePassenger(req, res, next) {
  try {
    const { rowCount } = await pool.query('DELETE FROM passengers WHERE id = $1', [req.params.id]);
    if (!rowCount) return res.status(404).json({ error: { message: 'Passenger not found.' } });
    res.json({ id: req.params.id });
  } catch (err) {
    next(err);
  }
}
