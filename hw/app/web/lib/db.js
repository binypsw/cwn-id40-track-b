'use strict';
const { Pool } = require('pg');
const { cfg } = require('./config');

function pool() {
  if (!global.__vocPool) {
    global.__vocPool = new Pool({ connectionString: cfg().DATABASE_URL, max: 12 });
    global.__vocPool.on('error', () => {});
  }
  return global.__vocPool;
}

function query(text, params) {
  return pool().query(text, params);
}

async function tx(fn) {
  const c = await pool().connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    try { await c.query('ROLLBACK'); } catch (e2) { /* ignore */ }
    throw e;
  } finally {
    c.release();
  }
}

module.exports = { pool, query, tx };
