import { useState } from 'react'
import { api } from '../api.js'
import { Modal, Field, ErrorNote, SERVICE_LABELS } from './ui.jsx'

// Create or edit a contract (procurement officer only).
export default function ContractForm({ contract, suppliers, departments, onClose, onSaved }) {
  const editing = Boolean(contract)
  const [form, setForm] = useState({
    title: contract?.title ?? '',
    supplier_id: contract?.supplier_id ?? '',
    department_id: contract?.department_id ?? '',
    start_date: contract?.start_date ?? '',
    end_date: contract?.end_date ?? '',
    amount: contract?.amount ?? '',
    status: contract?.status ?? 'active',
  })
  const [fields, setFields] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError(''); setFields({})
    const body = { ...form, supplier_id: Number(form.supplier_id), department_id: Number(form.department_id) }
    try {
      const saved = editing
        ? await api.put(`contracts.php?id=${contract.id}`, body)
        : await api.post('contracts.php', body)
      onSaved(saved)
    } catch (err) {
      setError(err.fields ? 'Please fix the highlighted fields.' : err.message)
      setFields(err.fields || {})
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal title={editing ? 'Edit contract' : 'New contract'} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <Field label="Title" error={fields.title}>
          <input value={form.title} onChange={set('title')} maxLength={150} required autoFocus />
        </Field>
        <div className="grid2">
          <Field label="Supplier" error={fields.supplier_id}>
            <select value={form.supplier_id} onChange={set('supplier_id')} required>
              <option value="">Choose…</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name} ({SERVICE_LABELS[s.service_type]})</option>)}
            </select>
          </Field>
          <Field label="Department" error={fields.department_id}>
            <select value={form.department_id} onChange={set('department_id')} required>
              <option value="">Choose…</option>
              {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </Field>
        </div>
        <div className="grid2">
          <Field label="Start date" error={fields.start_date}>
            <input type="date" value={form.start_date} onChange={set('start_date')} required />
          </Field>
          <Field label="End date" error={fields.end_date}>
            <input type="date" value={form.end_date} onChange={set('end_date')} required />
          </Field>
        </div>
        <div className="grid2">
          <Field label="Amount (PHP)" error={fields.amount}>
            <input type="number" min="0" step="0.01" value={form.amount} onChange={set('amount')} required />
          </Field>
          <Field label="Status" error={fields.status}>
            <select value={form.status} onChange={set('status')}>
              <option value="active">Active</option>
              <option value="expired">Expired</option>
              <option value="terminated">Terminated</option>
            </select>
          </Field>
        </div>
        <ErrorNote error={error} />
        <div className="form-actions">
          <button type="button" className="ghost" onClick={onClose}>Cancel</button>
          <button disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Create contract'}</button>
        </div>
      </form>
    </Modal>
  )
}
