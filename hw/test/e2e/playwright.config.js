const { defineConfig } = require('@playwright/test');
const OUT = process.env.E2E_OUT || '.out';
module.exports = defineConfig({
  testDir: './tests',
  outputDir: `${OUT}/test-results-${(process.env.E2E_JSON || 'results.json').replace(/\.json$/, '')}`,
  timeout: 150000,
  expect: { timeout: 10000 },
  workers: 1,               // ทุก TC ใช้ระบบเดียวกัน (reset ก่อนทุกข้อ) จึงรันทีละข้อ
  fullyParallel: false,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: `${OUT}/${process.env.E2E_JSON || 'results.json'}` }]],
  use: {
    baseURL: process.env.BASE_URL || 'http://host.docker.internal:3450',
    viewport: { width: 800, height: 500 },
    video: { mode: 'on', size: { width: 800, height: 500 } },
    actionTimeout: 15000,
    locale: 'th-TH',
  },
});
