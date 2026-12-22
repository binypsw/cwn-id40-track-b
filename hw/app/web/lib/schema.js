'use strict';
const bcrypt = require('bcryptjs');
const { query, tx } = require('./db');

const DDL = `
CREATE TABLE IF NOT EXISTS users (
  username text PRIMARY KEY,
  password_hash text NOT NULL,
  role text NOT NULL,
  unit text
);
CREATE TABLE IF NOT EXISTS batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  submitted_by text NOT NULL REFERENCES users(username),
  unit text,
  urgent boolean NOT NULL DEFAULT false,
  size int NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ord bigserial,
  batch_id uuid NOT NULL REFERENCES batches(id) ON DELETE CASCADE,
  item_no int NOT NULL,
  body text NOT NULL,
  length int NOT NULL,
  unit text,
  urgent boolean NOT NULL DEFAULT false,
  state text NOT NULL DEFAULT 'QUEUED',
  label text,
  conf_pct int,
  original_status text,
  status text,
  seq int,
  attempts int NOT NULL DEFAULT 0,
  upstream text,
  request_id text,
  raw jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  processing_since timestamptz,
  finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS items_queue_idx ON items (state, urgent, ord);
CREATE INDEX IF NOT EXISTS items_unit_idx ON items (unit, ord);
CREATE TABLE IF NOT EXISTS item_attempts (
  id bigserial PRIMARY KEY,
  item_id uuid NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  attempt_no int NOT NULL,
  http_status int,
  upstream text,
  request_id text,
  latency_ms int,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS overrides (
  id bigserial PRIMARY KEY,
  item_id uuid NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  old_status text,
  new_status text,
  reason text,
  by_user text,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS dispatch_state (
  id int PRIMARY KEY,
  urgent_streak int NOT NULL DEFAULT 0,
  next_seq int NOT NULL DEFAULT 1,
  paused boolean NOT NULL DEFAULT false
);
INSERT INTO dispatch_state (id) VALUES (1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS upstreams (
  addr text PRIMARY KEY,
  count int NOT NULL DEFAULT 0,
  last_ok timestamptz,
  last_fail timestamptz
);
`;

const USERS = [
  ['staff1', 'staff', 'U1'],
  ['staff2', 'staff', 'U2'],
  ['reviewer1', 'reviewer', null],
  ['admin1', 'admin', null],
];

async function ensureSchema() {
  let lastErr;
  for (let i = 0; i < 60; i++) {
    try {
      await query('SELECT 1');
      lastErr = null;
      break;
    } catch (e) {
      lastErr = e;
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
  if (lastErr) throw lastErr;
  await tx(async (c) => {
    await c.query('SELECT pg_advisory_xact_lock(42)');
    await c.query(DDL);
    const hash = bcrypt.hashSync('Hw-test-pass', 8);
    for (const [u, role, unit] of USERS) {
      await c.query('INSERT INTO users (username, password_hash, role, unit) VALUES ($1,$2,$3,$4) ON CONFLICT (username) DO NOTHING', [u, hash, role, unit]);
    }
  });
}

module.exports = { ensureSchema };
