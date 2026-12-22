// test ของทุก spec: fixture อัตโนมัติ reset ระบบก่อนทุก TC (ใช้ auto fixture เพราะ test.beforeEach ใน module ที่ใช้ร่วมกันจะผูกกับไฟล์แรกที่โหลดเท่านั้น)
const base = require('@playwright/test');
const L = require('./lib');
const test = base.test.extend({
  resetSystem: [async ({}, use) => {
    await L.reset();               // POST /api/test/reset (X-Test-Key) + เปิด Dispatcher
    await use();
  }, { auto: true }],
});
module.exports = { test, expect: base.expect, L };
