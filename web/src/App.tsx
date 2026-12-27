import React, { useEffect, useState } from 'react';

const API = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

type Tab = 'dashboard' | 'department' | 'exclusions' | 'prices';

export function App() {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [summary, setSummary] = useState<any>(null);
  const [selectedDept, setSelectedDept] = useState<string>('');
  const [deptDetail, setDeptDetail] = useState<any>(null);
  const [exclusions, setExclusions] = useState<any[]>([]);
  const [prices, setPrices] = useState<any[]>([]);
  const [statusMsg, setStatusMsg] = useState<string>('');

  async function loadAll() {
    const [sRes, eRes, pRes] = await Promise.all([
      fetch(`${API}/summary`),
      fetch(`${API}/exclusions`),
      fetch(`${API}/prices`),
    ]);
    if (sRes.ok) {
      const s = await sRes.json();
      setSummary(s);
      if (!selectedDept && s.departments?.length) {
        setSelectedDept(s.departments[0].department_code);
      }
    }
    if (eRes.ok) setExclusions((await eRes.json()).items ?? []);
    if (pRes.ok) setPrices((await pRes.json()).periods ?? []);
  }

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (!selectedDept) return;
    fetch(`${API}/departments/${selectedDept}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setDeptDetail);
  }, [selectedDept]);

  async function onUpload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setStatusMsg('Importing...');
    const res = await fetch(`${API}/imports`, { method: 'POST', body: form });
    setStatusMsg(res.ok ? 'Import complete.' : 'Import failed.');
    await loadAll();
  }

  const maxRunning =
    deptDetail?.daily_series?.reduce(
      (max: number, pt: any) => Math.max(max, Number(pt.running_charge_usd) || 0, Number(pt.budget_usd) || 0),
      1,
    ) ?? 1;

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 1120, margin: '24px auto', padding: '0 16px' }}>
      <h1>Tokenwise — AI Token Chargeback</h1>

      <form onSubmit={onUpload} style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16, padding: 12, border: '1px solid #ddd' }}>
        {['usage_events', 'price_sheet', 'model_aliases', 'departments', 'projects', 'user_department_history', 'users'].map((field) => (
          <label key={field} style={{ fontSize: 12 }}>
            {field}
            <input type="file" name={field} accept=".csv" />
          </label>
        ))}
        <button type="submit">Import Month</button>
        <a href={`${API}/exports/chargeback.csv`} download>Download Chargeback CSV</a>
        {statusMsg && <span>{statusMsg}</span>}
      </form>

      <nav style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
        <button onClick={() => setTab('dashboard')}>Dashboard</button>
        <button onClick={() => setTab('department')}>Department Detail</button>
        <button onClick={() => setTab('exclusions')}>Data Quality ({exclusions.length})</button>
        <button onClick={() => setTab('prices')}>Price Sheet</button>
      </nav>

      {tab === 'dashboard' && summary && (
        <>
          <div style={{ display: 'flex', gap: 24, marginBottom: 16 }}>
            <div><strong>Grand Total:</strong> ${summary.grand_total_usd}</div>
            <div><strong>Platform Fee:</strong> ${summary.platform_fee_allocated_usd}</div>
            <div><strong>Unallocated:</strong> ${summary.unallocated_direct_cost_usd}</div>
          </div>
          <table border={1} cellPadding={6} style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th>Dept</th><th>Direct</th><th>Fee Share</th><th>Total</th><th>Budget</th><th>% Used</th><th>Status</th><th>Breach Date</th>
              </tr>
            </thead>
            <tbody>
              {summary.departments.map((d: any) => (
                <tr key={d.department_code} onClick={() => { setSelectedDept(d.department_code); setTab('department'); }} style={{ cursor: 'pointer' }}>
                  <td>{d.department_code} — {d.department_name}</td>
                  <td>{d.direct_cost_usd}</td>
                  <td>{d.platform_share_usd}</td>
                  <td>{d.total_charge_usd}</td>
                  <td>{d.budget_usd || '—'}</td>
                  <td>{d.pct_of_budget ? `${d.pct_of_budget}%` : '—'}</td>
                  <td>{d.status}</td>
                  <td>{d.breach_date || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {tab === 'department' && deptDetail && (
        <>
          <div style={{ marginBottom: 12 }}>
            <label>
              Department:{' '}
              <select value={selectedDept} onChange={(e) => setSelectedDept(e.target.value)}>
                {(summary?.departments ?? []).map((d: any) => (
                  <option key={d.department_code} value={d.department_code}>{d.department_code}</option>
                ))}
              </select>
            </label>
            {deptDetail.summary?.breach_date && (
              <strong style={{ marginLeft: 16, color: '#b91c1c' }}>Breached on {deptDetail.summary.breach_date}</strong>
            )}
          </div>

          <h3>Daily Running Charge vs Budget</h3>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, height: 180, borderBottom: '1px solid #333', marginBottom: 16 }}>
            {deptDetail.daily_series.map((pt: any) => {
              const val = Number(pt.running_charge_usd) || 0;
              const budget = Number(pt.budget_usd) || 0;
              const over = budget > 0 && val > budget;
              const h = Math.round((val / maxRunning) * 160);
              return (
                <div key={pt.date} title={`${pt.date}: $${pt.running_charge_usd}`} style={{ flex: 1, height: h, background: over ? '#dc2626' : '#2563eb' }} />
              );
            })}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <div>
              <h3>By User</h3>
              <ul>{Object.entries(deptDetail.by_user || {}).map(([u, c]) => <li key={u}>{u}: ${String(c)}</li>)}</ul>
            </div>
            <div>
              <h3>By Model</h3>
              <ul>{Object.entries(deptDetail.by_model || {}).map(([m, c]) => <li key={m}>{m}: ${String(c)}</li>)}</ul>
            </div>
          </div>
        </>
      )}

      {tab === 'exclusions' && (
        <table border={1} cellPadding={6} style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th>Kind</th><th>Reason</th><th>Event ID</th><th>Model</th></tr></thead>
          <tbody>
            {exclusions.slice(0, 200).map((ex) => (
              <tr key={ex.id}><td>{ex.kind}</td><td>{ex.reason}</td><td>{ex.event_id}</td><td>{ex.model}</td></tr>
            ))}
          </tbody>
        </table>
      )}

      {tab === 'prices' && (
        <table border={1} cellPadding={6} style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr><th>Period Key</th><th>Model</th><th>Effective From</th><th>Events</th><th>Cost USD</th></tr></thead>
          <tbody>
            {prices.map((p) => (
              <tr key={p.key}><td>{p.key}</td><td>{p.model}</td><td>{p.effective_from}</td><td>{p.events}</td><td>{p.cost_usd}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
export default App;