import { useCallback, useEffect, useState } from 'react'
import { api } from '../api.js'
import { Modal, StateBadge, ErrorNote, peso, fmtDate } from './ui.jsx'
import RenewalForm from './RenewalForm.jsx'

// One contract with its renewal history. Officers can edit/delete/renew here; department heads only read.
export default function ContractDetail({ id, isOfficer, onClose, onChanged, onEdit }) {
  const [c, setC] = useState(null)
  const [error, setError] = useState('')
  const [renewalForm, setRenewalForm] = useState(null)   // null | { renewal? }

  const load = useCallback(async () => {
    try {
      setError('')
      setC(await api.get(`contracts.php?id=${id}`))
    } catch (e) { setError(e.message) }
  }, [id])
  useEffect(() => { load() }, [load])

  const latestId = c?.renewals?.length ? Math.max(...c.renewals.map((r) => r.id)) : null

  async function removeContract() {
    const n = c.renewals.length
    const extra = n ? ` Its ${n} renewal record${n === 1 ? '' : 's'} will be deleted too.` : ''
    if (!confirm(`Delete "${c.title}"?${extra}`)) return
    try { await api.del(`contracts.php?id=${c.id}`); onChanged(); onClose() }
    catch (e) { setError(e.message) }
  }

  async function removeRenewal(r) {
    if (!confirm('Delete this renewal? The contract end date goes back to the previous one.')) return
    try { await api.del(`renewals.php?id=${r.id}`); onChanged(); load() }
    catch (e) { setError(e.message) }
  }

  function renewalSaved() { setRenewalForm(null); onChanged(); load() }

  return (
    <Modal title={c ? c.title : 'Contract'} onClose={onClose} wide>
      <ErrorNote error={error} />
      {!c && !error && <p className="muted">Loading…</p>}
      {c && (
        <>
          <div className="detail-top"><StateBadge contract={c} /></div>
          <dl className="facts">
            <div><dt>Supplier</dt><dd>{c.supplier_name}</dd></div>
            <div><dt>Department</dt><dd>{c.department_name}</dd></div>
            <div><dt>Start date</dt><dd>{fmtDate(c.start_date)}</dd></div>
            <div><dt>End date</dt><dd>{fmtDate(c.end_date)}</dd></div>
            <div><dt>Amount</dt><dd>{peso(c.amount)}</dd></div>
            <div><dt>Status</dt><dd className="cap">{c.status}</dd></div>
          </dl>

          {isOfficer && (
            <div className="toolbar">
              {c.status !== 'terminated' && <button onClick={() => setRenewalForm({})}>Renew contract</button>}
              <button className="ghost" onClick={() => onEdit(c)}>Edit</button>
              <button className="ghost danger" onClick={removeContract}>Delete</button>
            </div>
          )}

          <h3>Renewal history</h3>
          {c.renewals.length === 0 ? <p className="muted">This contract has not been renewed yet.</p> : (
            <ul className="history">
              {c.renewals.map((r) => (
                <li key={r.id}>
                  <div className="history-main">
                    <strong>{fmtDate(r.previous_end_date)} → {fmtDate(r.new_end_date)}</strong>
                    <span className="muted">Renewed {fmtDate(r.renewed_on)} · {peso(r.amount)}</span>
                    {r.remarks && <span>{r.remarks}</span>}
                  </div>
                  {isOfficer && (
                    <span className="actions">
                      <button className="ghost" onClick={() => setRenewalForm({ renewal: r })}>Edit</button>
                      {r.id === latestId && <button className="ghost danger" onClick={() => removeRenewal(r)}>Delete</button>}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      {renewalForm && c && (
        <RenewalForm
          contract={c}
          renewal={renewalForm.renewal}
          isLatest={!renewalForm.renewal || renewalForm.renewal.id === latestId}
          onClose={() => setRenewalForm(null)}
          onSaved={renewalSaved}
        />
      )}
    </Modal>
  )
}
