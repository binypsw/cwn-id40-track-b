import { cfg } from '../lib/config';
import { currentUser } from '../lib/session';
import { can } from '../lib/auth';
import NavBar from './components/NavBar';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'VoiceOfCustomer' };

const CSS = `
body{font-family:system-ui,'Noto Sans Thai',sans-serif;margin:0;background:#f6f7f9;color:#1b1f24}
main{max-width:1280px;margin:0 auto;padding:16px}
nav{background:#12324f;color:#fff;padding:8px 16px;display:flex;gap:16px;align-items:center}
nav a{color:#cfe3f5;text-decoration:none} nav .sp{flex:1}
table{border-collapse:collapse;width:100%;background:#fff;font-size:13px}
th,td{border:1px solid #d7dce2;padding:4px 6px;text-align:left;vertical-align:top}
th{background:#eef1f5}
textarea{width:100%;min-height:220px;font-size:14px}
button,input,select{font-size:14px;padding:4px 8px}
.err{color:#b00020;margin:8px 0;white-space:pre-wrap} .ok{color:#0a6b2d;margin:8px 0}
.st-OK{color:#0a6b2d} .st-WARN{color:#a86300} .st-ALERT{color:#b00020;font-weight:bold} .st-INVALID{color:#6b2fa0} .st-ERROR{color:#555;font-weight:bold}
.red{background:#ffd9d9}
footer{max-width:1280px;margin:0 auto;padding:12px 16px;color:#566;font-size:12px}
.modal{position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center}
.modal>div{background:#fff;padding:16px;min-width:360px}
`;

export default function RootLayout({ children }) {
  const c = cfg();
  const user = currentUser();
  const links = [];
  if (can(user, 'submit')) links.push(['/submit', 'ส่งงาน']);
  if (can(user, 'results')) links.push(['/results', 'ผลวิเคราะห์']);
  if (can(user, 'report')) links.push(['/report', 'รายงาน']);
  if (can(user, 'telemetry')) links.push(['/telemetry', 'สถานะระบบ']);
  const stamp = [c.STUDENT_TAG, c.AI_MODE, c.GIT_COMMIT, new Date().toISOString(), c.INSTANCE_ID].filter(Boolean).join(' · ');
  return (
    <html lang="th">
      <head><style dangerouslySetInnerHTML={{ __html: CSS }} /></head>
      <body>
        <NavBar links={links} user={user ? `${user.username} (${user.role}${user.unit ? ' ' + user.unit : ''})` : null} />
        <main>{children}</main>
        <footer><span data-testid="build-stamp">{stamp}</span></footer>
      </body>
    </html>
  );
}
