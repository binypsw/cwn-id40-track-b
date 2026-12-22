'use strict';
// จุดเดียวที่อ่าน environment (รวมแฟลก BUG_MODE ตาม BUGS-SECRET.md)
function cfg() {
  const e = process.env;
  return {
    PORT: parseInt(e.PORT || '3430', 10),
    DATABASE_URL: e.DATABASE_URL || 'postgres://voc:voc@db:5432/voc',
    AI_MODE: e.AI_MODE || 'mock',
    AI_BASE_URL: (e.AI_BASE_URL || 'http://nginx:8080').replace(/\/+$/, ''),
    AI_API_KEY: e.AI_API_KEY || '',
    AI_MODEL: e.AI_MODEL || 'voc',
    AI_TIMEOUT_MS: parseInt(e.AI_TIMEOUT_MS || '60000', 10),
    ENABLE_TEST_API: e.ENABLE_TEST_API === '1',
    TEST_KEY: e.TEST_KEY || 'hw-test-key',
    BUG_MODE: e.BUG_MODE === '1',
    STUDENT_TAG: e.STUDENT_TAG || 'hw-40b-0f4bd9',
    GIT_COMMIT: (e.GIT_COMMIT || 'unknown').slice(0, 7),
    INSTANCE_ID: e.INSTANCE_ID || '',
    SESSION_SECRET: e.SESSION_SECRET || 'dev-only-session-secret',
    PROMPT_PATH: e.PROMPT_PATH || '/prompt/prompt.md',
    DISPATCH_CONCURRENCY: parseInt(e.DISPATCH_CONCURRENCY || '4', 10),
    STUCK_SECONDS: parseInt(e.STUCK_SECONDS || '90', 10),
  };
}
const MAX_ATTEMPTS_NORMAL = 3;
module.exports = { cfg, MAX_ATTEMPTS_NORMAL };
