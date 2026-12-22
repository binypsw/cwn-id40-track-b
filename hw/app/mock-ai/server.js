'use strict';
// mock-ai: vLLM-style /v1/chat/completions สำหรับ AI_MODE=mock (ไม่มี dependency)
const http = require('http');

const PORT = parseInt(process.env.PORT || '9000', 10);
const DELAY = parseInt(process.env.MOCK_DELAY_MS || '200', 10);
const NAME = process.env.MOCK_NAME || 'mock';
const PREFIX = /^\s*\[\[([^\]:\s]*):(\d{1,3})\]\] ?/;
const seen = new Map(); // key -> จำนวนครั้งที่เห็น (สำรองเมื่อไม่มี X-Attempt)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function decide(text) {
  const m = PREFIX.exec(text);
  if (!m) return { label: 'neu', conf: 90 };
  return { label: m[1], conf: Math.max(0, Math.min(100, parseInt(m[2], 10))) };
}

// ค่า logprob ที่ทำให้ exp(logprob) = conf/100 · conf 0 -> ค่าลบมากมาก
function labelLogprob(conf) {
  return conf <= 0 ? -1000 : Math.log(conf / 100);
}

function buildTokens(label, conf) {
  return [
    { token: '{"', logprob: -0.0001 * 0 },
    { token: 'label', logprob: 0 },
    { token: '":', logprob: 0 },
    { token: ' "', logprob: 0 },
    { token: label, logprob: labelLogprob(conf) },
    { token: '"}', logprob: 0 },
  ].map((t) => ({ token: t.token, logprob: t.logprob === 0 ? 0 : t.logprob, bytes: Array.from(Buffer.from(t.token)), top_logprobs: [] }));
}

function shouldFail(text, attemptHeader) {
  if (/poison/.test(text)) return true;
  if (/fail2/.test(text)) {
    let n;
    if (attemptHeader && /^\d+$/.test(attemptHeader)) n = parseInt(attemptHeader, 10);
    else { n = (seen.get(text) || 0) + 1; seen.set(text, n); }
    return n <= 2;
  }
  return false;
}

async function handle(req, res) {
  if (req.method === 'GET' && (req.url === '/health' || req.url === '/healthz')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end('{"status":"ok"}');
    return;
  }
  if (req.method !== 'POST' || !req.url.startsWith('/v1/chat/completions')) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end('{"error":"not found"}');
    return;
  }
  let body;
  try { body = JSON.parse(await readBody(req)); } catch (e) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end('{"error":"bad json"}');
    return;
  }
  const msgs = Array.isArray(body.messages) ? body.messages : [];
  const user = [...msgs].reverse().find((m) => m.role === 'user');
  const text = user && typeof user.content === 'string' ? user.content : '';
  await sleep(DELAY);
  if (shouldFail(text, req.headers['x-attempt'])) {
    res.writeHead(500, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { message: 'mock failure', type: 'server_error' } }));
    return;
  }
  const { label, conf } = decide(text);
  const toks = buildTokens(label, conf);
  const content = toks.map((t) => t.token).join('');
  const id = `chatcmpl-${NAME}-${Date.now()}`;
  const model = body.model || 'voc';
  const usage = { prompt_tokens: 10, completion_tokens: toks.length, total_tokens: 10 + toks.length };

  if (body.stream) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    for (const t of toks) {
      const chunk = { id, object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: { content: t.token }, logprobs: { content: [t] }, finish_reason: null }] };
      res.write(`data: ${JSON.stringify(chunk)}\n\n`);
    }
    res.write(`data: ${JSON.stringify({ id, object: 'chat.completion.chunk', model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\n`);
    if (body.stream_options && body.stream_options.include_usage) {
      res.write(`data: ${JSON.stringify({ id, object: 'chat.completion.chunk', model, choices: [], usage })}\n\n`);
    }
    res.write('data: [DONE]\n\n');
    res.end();
    return;
  }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({
    id, object: 'chat.completion', model,
    choices: [{ index: 0, message: { role: 'assistant', content }, logprobs: { content: toks }, finish_reason: 'stop' }],
    usage,
  }));
}

http.createServer((req, res) => {
  handle(req, res).catch(() => { try { res.writeHead(500); res.end(); } catch (e) { /* ignore */ } });
}).listen(PORT, '0.0.0.0', () => console.log(`${NAME} listening on ${PORT} delay=${DELAY}ms`));
