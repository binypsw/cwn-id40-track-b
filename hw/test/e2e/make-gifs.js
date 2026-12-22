// แปลงวิดีโอของแต่ละ TC เป็น GIF (ffmpeg palettegen · ≤ 8 fps · กว้าง ≤ 800)
// ใช้: node make-gifs.js [--only-failed] <results.json>... · GIF_DIR=/evidence/gif
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const args = process.argv.slice(2); const onlyFailed = args.includes('--only-failed');
const files = args.filter((a) => !a.startsWith('--'));
const outDir = process.env.GIF_DIR || '/evidence/gif'; fs.mkdirSync(outDir, { recursive: true });
const FPS = +(process.env.GIF_FPS || 8); const MAXSEC = +(process.env.GIF_MAXSEC || 45);
function* tests(s) { for (const sub of s.suites || []) yield* tests(sub); for (const sp of s.specs || []) yield sp; }
let n = 0; let bytes = 0;
for (const f of files) {
  const j = JSON.parse(fs.readFileSync(f, 'utf8'));
  for (const root of j.suites) for (const sp of tests(root)) {
    const m = /^(TC-[A-Z0-9-]+)/.exec(sp.title); if (!m) continue;
    const t = sp.tests[0]; const r = t.results[t.results.length - 1];
    if (!r || r.status === 'skipped') continue;
    if (onlyFailed && r.status === 'passed') continue;
    const v = (r.attachments || []).find((a) => a.name === 'video'); if (!v || !fs.existsSync(v.path)) { console.log('no video', m[1]); continue; }
    const out = path.join(outDir, `${m[1]}.gif`);
    execFileSync('ffmpeg', ['-y', '-v', 'error', '-t', String(MAXSEC), '-i', v.path, '-vf', `fps=${FPS},scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=48:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle`, '-loop', '0', out]);
    const sz = fs.statSync(out).size; n++; bytes += sz; console.log(`${m[1]}.gif ${(sz / 1024).toFixed(0)} KB`);
  }
}
console.log(`GIF ${n} ไฟล์ รวม ${(bytes / 1048576).toFixed(2)} MB`);
