'use client';
import { useState } from 'react';

export default function LoginForm() {
  const [username, setU] = useState('');
  const [password, setP] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
      const b = await res.json().catch(() => ({}));
      if (!res.ok) { setError(b.error || 'เข้าสู่ระบบไม่สำเร็จ'); setBusy(false); return; }
      window.location.href = b.home || '/';
    } catch (err) {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} style={{ maxWidth: 320 }}>
      <p><label>ชื่อผู้ใช้<br /><input data-testid="login-username" value={username} onChange={(e) => setU(e.target.value)} autoComplete="username" /></label></p>
      <p><label>รหัสผ่าน<br /><input data-testid="login-password" type="password" value={password} onChange={(e) => setP(e.target.value)} autoComplete="current-password" /></label></p>
      <button data-testid="login-submit" type="submit" disabled={busy}>เข้าสู่ระบบ</button>
      {error ? <div data-testid="login-error" className="err">{error}</div> : null}
    </form>
  );
}
