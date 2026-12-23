// Background traffic through the web (track B, text) while recording the failover scene. Needed because /telemetry only learns an
// upstream is down when the dispatcher sees a failed call. usage: ITEMS_FILE=<one text per line> node feed_items.mjs [--seconds 60] [--batch 3] [--every 1500]
import fs from 'node:fs'; import { chromium } from 'playwright';
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const WEB = (process.env.WEB_URL || 'http://127.0.0.1:3430').replace(/\/$/, '');
const SEC = Number(arg('--seconds', 60)), BATCH = Number(arg('--batch', 3)), EVERY = Number(arg('--every', 1500));
const lines = fs.readFileSync(process.env.ITEMS_FILE, 'utf8').split(/\r?\n/).filter(Boolean);
const browser = await chromium.launch(); const ctx = await browser.newContext(); const page = await ctx.newPage();
await page.goto(`${WEB}/login`, { waitUntil: 'domcontentloaded' });
await page.locator('[data-testid="login-username"]').fill(process.env.STAFF_USER || 'staff1');
await page.locator('[data-testid="login-password"]').fill(process.env.STAFF_PASS || 'Hw-test-pass');
await page.locator('[data-testid="login-submit"]').click();
await page.waitForURL((u) => !/\/login/.test(u.pathname), { timeout: 15000 });
const end = Date.now() + SEC * 1000; let sent = 0, rej = 0, k = 0;
while (Date.now() < end) {
  const batch = []; for (let i = 0; i < BATCH; i++) batch.push(lines[k++ % lines.length]);
  const r = await ctx.request.post(`${WEB}/api/batches`, { data: { lines: batch } }).catch(() => null);
  if (r && r.status() < 300) sent += BATCH; else rej++;
  await new Promise((s) => setTimeout(s, EVERY));
}
console.log(`feed done: items_sent=${sent} rejected_batches=${rej}`);
await browser.close();
