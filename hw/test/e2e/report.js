// สร้าง TEST-REPORT.md จากผล Playwright JSON + classification.json (+ report-notes.md)
// ใช้: node report.js <out.md> <results.json>...   (อยู่ในคอนเทนเนอร์หรือบนเครื่องก็ได้)
const fs = require('fs'); const path = require('path');
const [out, ...files] = process.argv.slice(2);
function* tests(s) { for (const sub of s.suites || []) yield* tests(sub); for (const sp of s.specs || []) yield sp; }
const rows = [];
for (const f of files) { const j = JSON.parse(fs.readFileSync(f, 'utf8')); for (const root of j.suites) for (const sp of tests(root)) {
  const t = sp.tests[0]; const r = t.results[t.results.length - 1]; const m = /^(TC-[A-Z0-9-]+)\s*·\s*(.*)$/s.exec(sp.title) || [null, sp.title, ''];
  const err = r && r.error ? String(r.error.message || '').replace(/\x1b\[[0-9;]*m/g, '').split('\n').filter(Boolean).slice(0, 3).join(' ⏎ ').slice(0, 260) : '';
  rows.push({ id: m[1], title: m[2], status: r ? r.status : 'unknown', ms: r ? r.duration : 0, err });
} }
const here = __dirname; const cls = fs.existsSync(path.join(here, 'classification.json')) ? JSON.parse(fs.readFileSync(path.join(here, 'classification.json'), 'utf8')) : {};
const notes = fs.existsSync(path.join(here, 'report-notes.md')) ? fs.readFileSync(path.join(here, 'report-notes.md'), 'utf8') : '';
const gifDir = process.env.GIF_REL || '../evidence/gif';
const pass = rows.filter((r) => r.status === 'passed').length; const fail = rows.filter((r) => r.status === 'failed' || r.status === 'timedOut').length; const skip = rows.filter((r) => r.status === 'skipped').length;
const L = [];
L.push(`# TEST REPORT · VoiceOfCustomer (แทร็ก B · ข้อ 2)`, '', `สร้างอัตโนมัติโดย \`hw/test/e2e/report.js\` · ${new Date().toISOString()} · โหมด ${process.env.REPORT_MODE || 'AI_MODE=mock BUG_MODE=0'} · Playwright 1.49.1 (chromium ใน docker)`, '');
L.push(`**สรุป: ${rows.length} TC · ผ่าน ${pass} · ไม่ผ่าน ${fail} · ข้าม ${skip}**`, '');
{ const gd=(process.env.GIF_CHECK_DIR || require('path').join(here,'..','..','evidence','gif')); const gs=fs.existsSync(gd)?fs.readdirSync(gd).filter(f=>f.endsWith('.gif')):[]; const tot=gs.reduce((a,f)=>a+fs.statSync(require('path').join(gd,f)).size,0); const mx=gs.reduce((a,f)=>Math.max(a,fs.statSync(require('path').join(gd,f)).size),0); L.push('GIF ใน hw/evidence/gif: '+gs.length+' ไฟล์ · รวม '+(tot/1048576).toFixed(2)+' MB · ใหญ่สุด '+(mx/1024).toFixed(0)+' KB',''); }
L.push('| TC | ทดสอบ | ผล | เวลา (s) | GIF | หมายเหตุ/สาเหตุ |', '|---|---|---|---|---|---|');
for (const r of rows) {
  const c = cls[r.id]; const gif = fs.existsSync(path.join(process.env.GIF_CHECK_DIR || path.join(here, '..', '..', 'evidence', 'gif'), `${r.id}.gif`)) ? `[gif](${gifDir}/${r.id}.gif)` : '—';
  const icon = r.status === 'passed' ? '✅ ผ่าน' : r.status === 'skipped' ? '⏭ ข้าม' : '❌ ไม่ผ่าน';
  const why = r.status === 'passed' ? (c ? c.note : '') : `${c ? `**${c.class}** · ${c.note}` : 'ยังไม่จัดสาเหตุ'}${r.err ? ` · \`${r.err.replace(/\|/g, '/')}\`` : ''}`;
  L.push(`| ${r.id} | ${r.title.replace(/\|/g, '/').slice(0, 110)} | ${icon} | ${(r.ms / 1000).toFixed(1)} | ${gif} | ${why} |`);
}
const failed = rows.filter((r) => r.status === 'failed' || r.status === 'timedOut');
L.push('', '## การจัดสาเหตุของข้อที่ไม่ผ่าน', '');
if (!failed.length) L.push('ไม่มีข้อที่ไม่ผ่านในรอบสุดท้าย (ข้อที่เคยไม่ผ่านระหว่างการพัฒนาชุดทดสอบอยู่ใน "ประวัติการแก้" ด้านล่าง)');
else { L.push('| TC | ประเภท | รายละเอียด |', '|---|---|---|'); for (const r of failed) { const c = cls[r.id] || { class: 'ยังไม่จัด', note: '' }; L.push(`| ${r.id} | ${c.class} | ${c.note} |`); } }
if (notes) L.push('', notes);
fs.writeFileSync(out, L.join('\n') + '\n');
console.log(`report: ${rows.length} TC pass=${pass} fail=${fail} skip=${skip} -> ${out}`);
