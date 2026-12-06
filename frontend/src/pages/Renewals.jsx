import { useCallback, useEffect, useState } from 'react'
import { api, qs } from '../api.js'
import { Pager, ErrorNote, peso, fmtDate } from '../components/ui.jsx'
import RenewalForm from '../components/RenewalForm.jsx'

// All renewals, newest first (procurement officer). Full CRUD:
//   create: "+ New renewal"   update: Edit   delete: Delete (latest renewal of a contract only; PHP enforces it)
export default function Renewals() {
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState([])
  const [meta, setMeta] = useState(null)
  const [contracts, setContracts] = useState([])
  const [latestByContract, setLatestByContract] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [form, setForm] = useState(null)   // null | { renewal? }

  const reload = useCallback(() => setReloadKey((k) => k + 1), [])
  const titleOf = (id) => contracts.find((c) => c.id === id)?.title ?? `Contract #${id}`

  // Contracts for the "pick a contract" list and for showing titles
  useEffect(() => {
    api.get('contracts.php?per_page=100').then((r) => setContracts(r.data)).catch(() => {})
  }, [reloadKey])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    api.get('renewals.php' + qs({ page }))
      .then((r) => { if (!cancelled) { setRows(r.data); setMeta(r.meta); setError('') } })
      .catch((e) => { if (!cancelled) setError(e.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [page, reloadKey])

  // The newest renewal of each contract (by id) is the only one that may be deleted or change its end date.
  useEffect(() => {
    const map = {}
    for (const c of contracts) if (c.renewals?.length) map[c.id] = Math.max(...c.renewals.map((r) => r.id))
    setLatestByContract(map)
  }, [contracts])

  async function remove(r) {
    if (!confirm('Delete this renewal? The contract end date goes back to the previous one.')) return
    try { setError(''); await api.del(`renewals.php?id=${r.id}`); reload() }
    catch (e) { setError(e.message) }
  }

  return (
    <section>
      <div className="page-head">
        <div><h1>Renewals</h1><p className="muted">Every renewal, newest first. Renewing moves the contract's end date.</p></div>
        <button onClick={() => setForm({})}>+ New renewal</button>
      </div>

      <ErrorNote error={error} />
      {loading && rows.length === 0 ? <p className="muted">Loading…</p> : (
        <div className="table-wrap">
          <table className="table static">
            <thead><tr><th>Contract</th><th>Renewed on</th><th>Old end</th><th>New end</th><th>Amount</th><th>Remarks</th><th></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td data-label="Contract"><strong>{titleOf(r.contract_id)}</strong></td>
                  <td data-label="Renewed on">{fmtDate(r.renewed_on)}</td>
                  <td data-label="Old end">{fmtDate(r.previous_end_date)}</td>
                  <td data-label="New end">{fmtDate(r.new_end_date)}</td>
                  <td data-label="Amount">{peso(r.amount)}</td>
                  <td data-label="Remarks">{r.remarks || '—'}</td>
                  <td className="actions-cell">
                    <button className="ghost" onClick={() => setForm({ renewal: r })}>Edit</button>
                    <button className="ghost danger" onClick={() => remove(r)}>Delete</button>
                  </td>
                </tr>
              ))}
              {!loading && rows.length === 0 && <tr className="empty"><td colSpan="7" className="muted">No renewals yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <Pager meta={meta} onPage={setPage} />

      {form && (
        <RenewalForm
          contracts={contracts.filter((c) => c.status !== 'terminated')}
          contract={form.renewal ? contracts.find((c) => c.id === form.renewal.contract_id) : undefined}
          renewal={form.renewal}
          isLatest={!form.renewal || !latestByContract[form.renewal.contract_id] || latestByContract[form.renewal.contract_id] === form.renewal.id}
          onClose={() => setForm(null)}
          onSaved={() => { setForm(null); reload() }}
        />
      )}
    </section>
  )
}
