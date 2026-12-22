'use client';
import { useState } from 'react';

export default function SubmitForm() {
  const [text, setText] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [error, setError] = useState('');
  const [okMsg, setOkMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    setError('');
    setOkMsg('');
    try {
      const res = await fetch('/api/batches', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, urgent }) });
      const b = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 403) { window.location.href = '/login'; return; }
      if (!res.ok) {
        const ra = res.headers.get('Retry-After');
        setError((b.error || `ส่งไม่สำเร็จ (${res.status})`) + (ra ? ` · Retry-After ${ra} วินาที` : ''));
      } else {
        setOkMsg(`รับแล้ว ${b.size} รายการ`);
        setText('');
      }
    } catch (e) {
      setError('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้');
    }
    setBusy(false);
  }

  return (
    <div>
      <p>1 บรรทัด = 1 ข้อความ (ชุดละ 1-30 รายการ ข้อความละ 1-500 ตัวอักษร)</p>
      <textarea data-testid="submit-text" value={text} onChange={(e) => setText(e.target.value)} />
      <p>
        <label><input data-testid="submit-urgent" type="checkbox" checked={urgent} onChange={(e) => setUrgent(e.target.checked)} /> ด่วน (ไม่เกิน 5 รายการ)</label>{' '}
        <button data-testid="submit-send" onClick={send} disabled={busy}>ส่ง</button>
      </p>
      {error ? <div data-testid="submit-error" className="err">{error}</div> : null}
      {okMsg ? <div data-testid="submit-ok" className="ok">{okMsg}</div> : null}
    </div>
  );
}
