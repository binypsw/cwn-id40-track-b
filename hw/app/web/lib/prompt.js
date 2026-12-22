'use strict';
const fs = require('fs');
const { cfg } = require('./config');

// อ่านบล็อกโค้ดแรกใต้หัวข้อ "## System prompt" ของ results/train/prompt.md
function extractSystemPrompt(md) {
  const idx = md.indexOf('## System prompt');
  const rest = idx >= 0 ? md.slice(idx) : md;
  const m = /```[a-zA-Z]*\n([\s\S]*?)```/.exec(rest);
  return (m ? m[1] : md).trim();
}

let cached = null;
function systemPrompt() {
  if (cached) return cached;
  const md = fs.readFileSync(cfg().PROMPT_PATH, 'utf8');
  cached = extractSystemPrompt(md);
  return cached;
}

module.exports = { extractSystemPrompt, systemPrompt };
