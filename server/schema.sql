-- Bus Booking schema
-- Ids are generated in the application with crypto.randomUUID(); no extension needed.
-- After editing this file, run `npm run schema:build` to regenerate server/schema.js.

-- Internal bookkeeping (schema version marker, etc.). Also created by bootstrap.js.
CREATE TABLE IF NOT EXISTS app_meta (
  key        VARCHAR(60) PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Pickup areas are configured separately for each event.
CREATE TABLE IF NOT EXISTS areas (
  id         UUID PRIMARY KEY,
  name       VARCHAR(100) NOT NULL,
  event_key  VARCHAR(30) NOT NULL DEFAULT 'advance-sewa',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Migrate databases created before areas were event-scoped.
ALTER TABLE areas ADD COLUMN IF NOT EXISTS event_key VARCHAR(30);
UPDATE areas SET event_key = 'advance-sewa' WHERE event_key IS NULL;
ALTER TABLE areas ALTER COLUMN event_key SET NOT NULL;
ALTER TABLE areas ALTER COLUMN event_key SET DEFAULT 'advance-sewa';
ALTER TABLE areas DROP CONSTRAINT IF EXISTS areas_name_key;
ALTER TABLE areas DROP CONSTRAINT IF EXISTS chk_areas_event_key;
ALTER TABLE areas ADD CONSTRAINT chk_areas_event_key
  CHECK (event_key IN ('advance-sewa', 'sant-samagam'));
CREATE UNIQUE INDEX IF NOT EXISTS areas_event_name_key ON areas (event_key, lower(name));

-- Login accounts. Default admin/user rows are seeded from .env on first start.
CREATE TABLE IF NOT EXISTS users (
  id            UUID PRIMARY KEY,
  username      VARCHAR(40) NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role          VARCHAR(10) NOT NULL CHECK (role IN ('admin', 'user')),
  label         VARCHAR(60) NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS users_username_lower_idx ON users (lower(username));

-- Per-event fare guidance used by the registration form and reports.
CREATE TABLE IF NOT EXISTS fare_configs (
  event_key    VARCHAR(30) PRIMARY KEY CHECK (event_key IN ('advance-sewa', 'sant-samagam')),
  fare_per_day NUMERIC(10, 2) NOT NULL CHECK (fare_per_day > 0),
  stay_fare    NUMERIC(10, 2) NOT NULL DEFAULT 180 CHECK (stay_fare > 0),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Migrate databases created before the flat stay fare was added.
ALTER TABLE fare_configs ADD COLUMN IF NOT EXISTS stay_fare NUMERIC(10, 2);
UPDATE fare_configs SET stay_fare = 180 WHERE stay_fare IS NULL;
ALTER TABLE fare_configs ALTER COLUMN stay_fare SET NOT NULL;
ALTER TABLE fare_configs ALTER COLUMN stay_fare SET DEFAULT 180;
ALTER TABLE fare_configs DROP CONSTRAINT IF EXISTS chk_stay_fare;
ALTER TABLE fare_configs ADD CONSTRAINT chk_stay_fare CHECK (stay_fare > 0);

INSERT INTO fare_configs (event_key, fare_per_day, stay_fare) VALUES
  ('advance-sewa', 190, 180),
  ('sant-samagam', 190, 180)
ON CONFLICT (event_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS passengers (
  id              UUID PRIMARY KEY,
  name            VARCHAR(100) NOT NULL,
  gender          VARCHAR(10)  NOT NULL CHECK (gender IN ('Male', 'Female', 'Other')),
  passenger_type  VARCHAR(20)  NOT NULL CHECK (passenger_type IN ('Satsang', 'Sewadal')),
  contact         VARCHAR(15)  NOT NULL,
  area            VARCHAR(100) NOT NULL,
  journey_mode    VARCHAR(10)  NOT NULL CHECK (journey_mode IN ('Single', 'Range', 'Multiple', 'Stay')),
  event_key       VARCHAR(30)  NOT NULL DEFAULT 'advance-sewa' CHECK (event_key IN ('advance-sewa', 'sant-samagam')),
  fare_status     VARCHAR(10)  NOT NULL CHECK (fare_status IN ('Pending', 'Cash', 'Online', 'Partial')),
  fare_amount     NUMERIC(10, 2),
  payment_date    DATE,
  transaction_id  VARCHAR(100),
  journey         VARCHAR(20) NOT NULL DEFAULT 'Ground',
  remarks         TEXT NOT NULL DEFAULT '',
  created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),

  CONSTRAINT chk_fare_fields CHECK (
    (fare_status = 'Pending' AND fare_amount IS NULL
      AND payment_date IS NULL AND transaction_id IS NULL)
    OR
    (fare_status IN ('Cash', 'Online', 'Partial') AND fare_amount IS NOT NULL
      AND payment_date IS NOT NULL)
  ),

  CONSTRAINT chk_transaction_field CHECK (
    (fare_status = 'Online' AND transaction_id IS NOT NULL)
    OR (fare_status <> 'Online' AND transaction_id IS NULL)
  )
);

-- A passenger can travel on one date, a consecutive range, or several separate dates.
CREATE TABLE IF NOT EXISTS passenger_journey_dates (
  passenger_id UUID NOT NULL REFERENCES passengers(id) ON DELETE CASCADE,
  journey_date DATE NOT NULL,
  sequence     INTEGER NOT NULL,
  PRIMARY KEY (passenger_id, sequence)
);

-- Fare received for each journey date on multi-date bookings.
CREATE TABLE IF NOT EXISTS passenger_date_fares (
  passenger_id   UUID NOT NULL REFERENCES passengers(id) ON DELETE CASCADE,
  journey_date   DATE NOT NULL,
  journey        VARCHAR(20) NOT NULL DEFAULT 'Ground' CHECK (journey IN ('Ground', 'Andheri', 'Both side')),
  fare_status    VARCHAR(10) NOT NULL CHECK (fare_status IN ('Pending', 'Cash', 'Online', 'Partial')),
  fare_amount    NUMERIC(10, 2),
  payment_date   DATE,
  transaction_id VARCHAR(100),
  PRIMARY KEY (passenger_id, journey_date),

  CONSTRAINT chk_date_fare_fields CHECK (
    (fare_status = 'Pending' AND fare_amount IS NULL
      AND payment_date IS NULL AND transaction_id IS NULL)
    OR
    (fare_status IN ('Cash', 'Online', 'Partial') AND fare_amount IS NOT NULL
      AND payment_date IS NOT NULL)
  ),

  CONSTRAINT chk_date_transaction_field CHECK (
    (fare_status = 'Online' AND transaction_id IS NOT NULL)
    OR (fare_status <> 'Online' AND transaction_id IS NULL)
  )
);

-- Upgrade a database created before multi-date support.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'passengers' AND column_name = 'date_of_journey'
  ) THEN
    IF NOT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_name = 'passengers' AND column_name = 'journey_mode'
    ) THEN
      ALTER TABLE passengers ADD COLUMN journey_mode VARCHAR(10);
    END IF;

    UPDATE passengers SET journey_mode = 'Single' WHERE journey_mode IS NULL;

    INSERT INTO passenger_journey_dates (passenger_id, journey_date, sequence)
    SELECT id, date_of_journey, 1
    FROM passengers
    WHERE date_of_journey IS NOT NULL
    ON CONFLICT (passenger_id, sequence) DO NOTHING;

    ALTER TABLE passengers ALTER COLUMN journey_mode SET NOT NULL;
    ALTER TABLE passengers DROP COLUMN date_of_journey;
  END IF;
END $$;

ALTER TABLE passengers DROP CONSTRAINT IF EXISTS passengers_journey_mode_check;
ALTER TABLE passengers DROP CONSTRAINT IF EXISTS chk_journey_mode;
ALTER TABLE passengers ADD CONSTRAINT chk_journey_mode
  CHECK (journey_mode IN ('Single', 'Range', 'Multiple', 'Stay'));

-- Backfill the Type column for databases created before it was added.
ALTER TABLE passengers ADD COLUMN IF NOT EXISTS passenger_type VARCHAR(20);
UPDATE passengers SET passenger_type = 'Satsang' WHERE passenger_type IS NULL;
ALTER TABLE passengers ALTER COLUMN passenger_type SET NOT NULL;
ALTER TABLE passengers DROP CONSTRAINT IF EXISTS chk_passenger_type;
ALTER TABLE passengers ADD CONSTRAINT chk_passenger_type
  CHECK (passenger_type IN ('Satsang', 'Sewadal'));

DROP INDEX IF EXISTS idx_passengers_journey_date;
CREATE INDEX IF NOT EXISTS idx_passenger_dates_date ON passenger_journey_dates (journey_date);
CREATE INDEX IF NOT EXISTS idx_date_fares_date ON passenger_date_fares (journey_date);
CREATE INDEX IF NOT EXISTS idx_passengers_contact ON passengers (contact);

-- Event support (migrate older DBs)
ALTER TABLE passengers ADD COLUMN IF NOT EXISTS event_key VARCHAR(30);
UPDATE passengers SET event_key = 'advance-sewa' WHERE event_key IS NULL;
ALTER TABLE passengers ALTER COLUMN event_key SET NOT NULL;
ALTER TABLE passengers ALTER COLUMN event_key SET DEFAULT 'advance-sewa';
ALTER TABLE passengers DROP CONSTRAINT IF EXISTS chk_event_key;
ALTER TABLE passengers ADD CONSTRAINT chk_event_key
  CHECK (event_key IN ('advance-sewa', 'sant-samagam'));
CREATE INDEX IF NOT EXISTS idx_passengers_event_key ON passengers (event_key);
CREATE INDEX IF NOT EXISTS idx_passengers_event_created
  ON passengers (event_key, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_passengers_event_identity
  ON passengers (event_key, contact, lower(name));

-- Journey pickup type per passenger (Ground / Andheri / Both side).
ALTER TABLE passengers ADD COLUMN IF NOT EXISTS journey VARCHAR(20);
UPDATE passengers SET journey = 'Ground' WHERE journey IS NULL OR journey = '';
ALTER TABLE passengers ALTER COLUMN journey SET NOT NULL;
ALTER TABLE passengers ALTER COLUMN journey SET DEFAULT 'Ground';
ALTER TABLE passengers DROP CONSTRAINT IF EXISTS chk_passenger_journey;
ALTER TABLE passengers ADD CONSTRAINT chk_passenger_journey
  CHECK (journey IN ('Ground', 'Andheri', 'Both side'));

-- Journey pickup type per fare date.
ALTER TABLE passenger_date_fares ADD COLUMN IF NOT EXISTS journey VARCHAR(20);
UPDATE passenger_date_fares SET journey = 'Ground' WHERE journey IS NULL OR journey = '';
ALTER TABLE passenger_date_fares ALTER COLUMN journey SET NOT NULL;
ALTER TABLE passenger_date_fares ALTER COLUMN journey SET DEFAULT 'Ground';
ALTER TABLE passenger_date_fares DROP CONSTRAINT IF EXISTS chk_date_fare_journey;
ALTER TABLE passenger_date_fares ADD CONSTRAINT chk_date_fare_journey
  CHECK (journey IN ('Ground', 'Andheri', 'Both side'));

-- Per-passenger remarks/notes (editable from report).
ALTER TABLE passengers ADD COLUMN IF NOT EXISTS remarks TEXT;
UPDATE passengers SET remarks = '' WHERE remarks IS NULL;
ALTER TABLE passengers ALTER COLUMN remarks SET NOT NULL;
ALTER TABLE passengers ALTER COLUMN remarks SET DEFAULT '';
