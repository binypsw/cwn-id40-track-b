'use client';
import { useEffect, useRef, useState } from 'react';

const STATUS_OPTIONS = ['OK', 'WARN', 'ALERT', 'INVALID'];

export default function ResultsTable({ canOverride, canResubmit }) {
  const [items, setItems] = useState([]);
  const [dlg, setDlg] = useState(null);
  const [status, setStatus] = useState('OK');
  const [reason, setReason] = useState('');
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const timer = useRef(null);

  async function load() {
    try {
      const res = await fetch('/api/results', { cache: 'no-store' });
      if (res.status === 401 || res.status === 403) { window.location.href = '/login'; return; }
      const b = await res.json();
      setItems(b.items || []);
    } catch (e) { /* ลองใหม่รอบถัดไป */ }
  }

  useEffect(() => {
    load();
    timer.current = setInterval(load, 1500);
    return () => clearInterval(timer.current);
  }, []);

  function openDlg(it) {
    setDlg(it);
    setStatus(it.status === 'OK' ? 'WARN' : 'OK');
    setReason('');
    setErr('');
  }

  async function submitOverride() {
    setErr('');
    const res = await fetch(`/api/items/${dlg.id}/override`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status, reason }) });
    const b = await res.json().catch(() => ({}));
    if (!res.ok) { setErr(b.error || `แก้ผลไม่สำเร็จ (${res.status})`); return; }
    setDlg(null);
    load();
  }

  async function resubmit(it) {
    setNote('');
    const res = await fetch(`/api/items/${it.id}/resubmit`, { method: 'POST' });
    const b = await res.json().catch(() => ({}));
    setNote(res.ok ? 'ส่งใหม่แล้ว' : (b.error || `ส่งใหม่ไม่สำเร็จ (${res.status})`));
    load();
  }

  return (
    <div>
      <div>{items.length} รายการ{note ? ` · ${note}` : ''}</div>
      <table>
        <thead>
          <tr><th>#</th><th>ทีม</th><th>ด่วน</th><th>ข้อความ</th><th>ประเภท</th><th>conf_pct</th><th>สถานะ</th><th>สถานะเดิม</th><th>seq</th><th>ลอง</th><th></th></tr>
        </thead>
        <tbody>
          {items.map((it) => (
            <tr key={it.id} data-testid="result-row"
              data-item={it.item_no} data-unit={it.unit || ''} data-urgent={it.urgent ? 'true' : 'false'}
              data-status={it.status} data-original-status={it.original_status}
              data-seq={it.seq === null || it.seq === undefined ? '' : it.seq} data-attempts={it.attempts}
              data-upstream={it.upstream} data-request-id={it.request_id}>
              <td>{it.item_no}</td>
              <td>{it.unit}</td>
              <td>{it.urgent ? 'ด่วน' : ''}</td>
              <td>{it.text}</td>
              <td>{it.label || ''}</td>
              <td>{it.conf_pct === null || it.conf_pct === undefined ? '' : it.conf_pct}</td>
              <td className={`st-${it.status}`}>{it.status}</td>
              <td>{it.original_status}</td>
              <td>{it.seq === null || it.seq === undefined ? '' : it.seq}</td>
              <td>{it.attempts}</td>
              <td>
                {canOverride && it.state === 'DONE' ? <button data-testid="override-open" onClick={() => openDlg(it)}>แก้ผล</button> : null}
                {canResubmit && it.state === 'ERROR' ? <button data-testid="resubmit" onClick={() => resubmit(it)}>ส่งใหม่</button> : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {dlg ? (
        <div className="modal"><div role="dialog">
          <h3>แก้ผลรายการ #{dlg.item_no}</h3>
          <p>สถานะเดิมจากโมเดล: <b data-testid="override-original">{dlg.original_status}</b> · สถานะปัจจุบัน: <b>{dlg.status}</b></p>
          <p><label>สถานะใหม่ <select data-testid="override-status" value={status} onChange={(e) => setStatus(e.target.value)}>
            {STATUS_OPTIONS.map((s) => (<option key={s} value={s}>{s}</option>))}
          </select></label></p>
          <p><label>เหตุผล (อย่างน้อย 10 ตัวอักษร)<br /><textarea data-testid="override-reason" style={{ minHeight: 70 }} value={reason} onChange={(e) => setReason(e.target.value)} /></label></p>
          {err ? <div data-testid="override-error" className="err">{err}</div> : null}
          <button data-testid="override-submit" onClick={submitOverride}>บันทึก</button>{' '}
          <button onClick={() => setDlg(null)}>ยกเลิก</button>
        </div></div>
      ) : null}
    </div>
  );
}
