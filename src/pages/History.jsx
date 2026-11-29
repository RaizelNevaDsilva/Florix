import { useState } from 'react'
import { useFlorix } from '../store.jsx'
import { Badge, Empty, fmtDate } from '../components/ui.jsx'

const tone = { success: 'ok', partial: 'warn', failed: 'bad' }
export default function History() {
  const { history, rows } = useFlorix()
  const [f, setF] = useState('all')
  const list = history.filter(h => f === 'all' || h.plantId === f)
  return (
    <>
      <header className="page-head split"><div><h1>Watering History</h1><p>Logged by the robot after every watering.</p></div>
        <select value={f} onChange={e => setF(e.target.value)} aria-label="Filter by plant">
          <option value="all">All plants</option>{rows.map(r => <option key={r.id} value={r.id}>{r.name} ({r.id})</option>)}</select></header>
      <section className="card table-wrap">
        {list.length ? <table>
          <thead><tr><th>Plant</th><th>Date & time</th><th>Before</th><th>After</th><th>Pump</th><th>Result</th></tr></thead>
          <tbody>{list.map(h => (
            <tr key={h.key}><td><b>{h.plantName}</b><small>{h.plantId}</small></td><td>{fmtDate(h.timestamp)}</td>
              <td>{h.before}%</td><td>{h.after}% <small className={h.after >= h.before ? 'up' : ''}>{h.after - h.before >= 0 ? '+' : ''}{h.after - h.before}</small></td>
              <td>{h.durationSec}s</td><td><Badge tone={tone[h.result] || 'muted'}>{h.result}</Badge></td></tr>))}</tbody>
        </table> : <Empty>No watering events recorded.</Empty>}
      </section>
    </>
  )
}
