'use strict';
const http = require('http');
const next = require('next');
const { cfg } = require('./lib/config');
const { ensureSchema } = require('./lib/schema');
const { startDispatcher } = require('./lib/dispatcher');

async function main() {
  const c = cfg();
  await ensureSchema();
  const app = next({ dev: false, hostname: '0.0.0.0', port: c.PORT });
  await app.prepare();
  const handle = app.getRequestHandler();
  http.createServer((req, res) => handle(req, res)).listen(c.PORT, '0.0.0.0', () => {
    console.log(`web listening on ${c.PORT} mode=${c.AI_MODE}`);
  });
  startDispatcher();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
