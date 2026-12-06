import { useState } from 'react'
import { api } from '../api.js'
import { Modal, Field, ErrorNote, fmtDate, todayISO } from './ui.jsx'

// Create or correct a renewal.
//   create: pass `contract` (fixed contract) or `contracts` (a list to pick from)
//   edit:   pass `renewal`; `isLatest` says whether new_end_date may still change
export default function RenewalForm({ contract, contracts, renewal, isLatest = true, onClose, onSaved }) {
  const editing = Boolean(renewal)
  const [contractId, setContractId] = useState(contract?.id ?? renewal?.contract_id ?? '')
  const picked = contract ?? contracts?.find((c) => String(c.id) === String(contractId))
  const [form, setForm] = useState({
    new_end_date: renewal?.new_end_date ?? '',
    amount: renewal?.amount ?? contract?.amount ?? '',
    renewed_on: renewal?.renewed_on ?? todayISO(),
    remarks: renewal?.remarks ?? '',
  })
  const [fields, setFields] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError(''); setFields({})
    try {
      let saved
      if (editing) {
        const body = { renewed_on: form.renewed_on, amount: form.amount, remarks: form.remarks }
        if (isLatest) body.new_end_date = form.new_end_date
        saved = await api.put(`renewals.php?id=${renewal.id}`, body)
      } else {
        saved = await api.post('renewals.php', { ...form, contract_id: Number(contractId) })
      }
      onSaved(saved)
    } catch (err) {
      setError(err.fields ? 'Please fix the highlighted fields.' : err.message)
      setFields(err.fields || {})
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={editing ? 'Correct renewal' : 'Renew contract'} onClose={onClose}>
      <form onSubmit={submit} className="form">
        {contracts && !contract && !editing && (
          <Field label="Contract" error={fields.contract_id}>
            <select value={contractId} onChange={(e) => setContractId(e.target.value)} required>
              <option value="">Choose a contract…</option>
              {contracts.map((c) => <option key={c.id} value={c.id}>{c.title} (ends {fmtDate(c.end_date)})</option>)}
            </select>
          </Field>
        )}
        {picked && !editing && (
          <p className="hint">Current end date: <strong>{fmtDate(picked.end_date)}</strong>. The new end date must be later.</p>
        )}
        {editing && !isLatest && (
          <p className="hint">Only the latest renewal can change its new end date. You can still correct the other fields.</p>
        )}
        <div className="grid2">
          <Field label="New end date" error={fields.new_end_date}>
            <input type="date" value={form.new_end_date} onChange={set('new_end_date')} required disabled={editing && !isLatest} />
          </Field>
          <Field label="Renewed on" error={fields.renewed_on}>
            <input type="date" value={form.renewed_on} onChange={set('renewed_on')} required />
          </Field>
        </div>
        <Field label="Amount (PHP)" error={fields.amount}>
          <input type="number" min="0" step="0.01" value={form.amount} onChange={set('amount')} required />
        </Field>
        <Field label="Remarks (optional)" error={fields.remarks}>
          <textarea rows="2" maxLength={500} value={form.remarks ?? ''} onChange={set('remarks')} />
        </Field>
        <ErrorNote error={error} />
        <div className="form-actions">
          <button type="button" className="ghost" onClick={onClose}>Cancel</button>
          <button disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Renew contract'}</button>
        </div>
      </form>
    </Modal>
  )
}
