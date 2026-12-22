'use client';
import { useEffect, useState } from 'react';

export default function ReportView({ initialDate }) {
  const [date, setDate] = useState(initialDate);
  const [rows, setRows] = useState([]);

  async function load(d) {
    try {
      const res = await fetch(`/api/report?date=${encodeURIComponent(d)}`, { cache: 'no-store' });
      if (res.status === 401 || res.status === 403) { window.location.href = '/login'; return; }
      const b = await res.json();
      setRows(b.rows || []);
    } catch (e) { /* ลองใหม่ */ }
  }

  useEffect(() => {
    if (!date) return undefined;
    load(date);
    const t = setInterval(() => load(date), 2000);
    return () => clearInterval(t);
  }, [date]);

  return (
    <div>
      <p>
        <label>วันที่ (Asia/Bangkok) <input data-testid="report-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>{' '}
        <a data-testid="report-export-csv" href={`/api/report/csv?date=${encodeURIComponent(date)}`} download style={{ padding: '4px 8px', border: '1px solid #888', background: '#eee', color: '#000', textDecoration: 'none' }}>ดาวน์โหลด CSV</a>
      </p>
      <table>
        <thead><tr><th>ทีม</th><th>รวม</th><th>OK</th><th>WARN</th><th>ALERT</th><th>INVALID</th><th>ERROR</th><th>% ปกติ</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.unit} data-testid="report-row" className={r.red ? 'red' : ''}
              data-unit={r.unit} data-ok-rate={r.ok_rate} data-alert={r.red ? 'red' : 'none'} data-total={r.total}
              data-n-ok={r.ok} data-n-warn={r.warn} data-n-alert={r.alert} data-n-invalid={r.invalid} data-n-error={r.error}>
              <td>{r.unit}</td><td>{r.total}</td><td>{r.ok}</td><td>{r.warn}</td><td>{r.alert}</td><td>{r.invalid}</td><td>{r.error}</td><td>{r.ok_rate}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
