'use client';
import { useEffect, useState } from 'react';

export default function TelemetryView() {
  const [t, setT] = useState(null);

  async function load() {
    try {
      const res = await fetch('/api/telemetry', { cache: 'no-store' });
      if (res.status === 401 || res.status === 403) { window.location.href = '/login'; return; }
      setT(await res.json());
    } catch (e) { /* ลองใหม่ */ }
  }

  useEffect(() => {
    load();
    const i = setInterval(load, 1500);
    return () => clearInterval(i);
  }, []);

  if (!t) return <div>กำลังโหลด...</div>;
  return (
    <div>
      <p>รายการปกติที่ค้างในคิว (QUEUED + PROCESSING): <b data-testid="telemetry-pending">{t.pending}</b></p>
      <p>Dispatcher: {t.paused ? 'หยุด' : 'ทำงาน'} · {Object.entries(t.by_state).map(([k, v]) => `${k}=${v}`).join(' ')}</p>
      <table>
        <thead><tr><th>upstream</th><th>สถานะ</th><th>จำนวนคำตอบ</th></tr></thead>
        <tbody>
          {t.upstreams.map((u) => (
            <tr key={u.addr} data-testid="upstream-row" data-upstream={u.addr} data-state={u.state} data-count={u.count}>
              <td>{u.addr}</td><td>{u.state}</td><td>{u.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
