'use strict';
const crypto = require('crypto');
const { cfg } = require('./config');

const COOKIE = 'hw_session';
const TTL_MS = 12 * 3600 * 1000;

function sign(payload) {
  return crypto.createHmac('sha256', cfg().SESSION_SECRET).update(payload).digest('base64url');
}

function makeToken(user) {
  const payload = Buffer.from(JSON.stringify({ u: user.username, r: user.role, un: user.unit || null, exp: Date.now() + TTL_MS })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const i = token.lastIndexOf('.');
  if (i < 0) return null;
  const payload = token.slice(0, i);
  const sig = token.slice(i + 1);
  const exp = sign(payload);
  const a = Buffer.from(sig);
  const b = Buffer.from(exp);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const o = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!o.exp || o.exp < Date.now()) return null;
    return { username: o.u, role: o.r, unit: o.un };
  } catch (e) {
    return null;
  }
}

// สิทธิ์ตามเมทริกซ์ G12
const CAN = {
  submit: ['staff'],
  results: ['staff', 'reviewer'],
  override: ['reviewer'],
  report: ['reviewer'],
  telemetry: ['admin'],
};
function can(user, action) {
  return !!user && CAN[action].includes(user.role);
}

function homeFor(user) {
  if (!user) return '/login';
  if (user.role === 'staff') return '/submit';
  if (user.role === 'reviewer') return '/results';
  return '/telemetry';
}

module.exports = { COOKIE, makeToken, verifyToken, can, homeFor };
