import { useCallback, useEffect, useState } from 'react'
import { api, qs } from '../api.js'
import { Modal, Field, Pager, ErrorNote, SERVICE_LABELS, useDebounced } from '../components/ui.jsx'

const EMPTY = { name: '', service_type: 'internet', contact_person: '', contact_number: '', email: '' }

function SupplierForm({ supplier, onClose, onSaved }) {
  const editing = Boolean(supplier)
  const [form, setForm] = useState(supplier ? {
    name: supplier.name, service_type: supplier.service_type, contact_person: supplier.contact_person ?? '',
    contact_number: supplier.contact_number ?? '', email: supplier.email ?? '',
  } : EMPTY)
  const [fields, setFields] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError(''); setFields({})
    try {
      if (editing) await api.put(`suppliers.php?id=${supplier.id}`, form)
      else await api.post('suppliers.php', form)
      onSaved()
    } catch (err) {
      setError(err.fields ? 'Please fix the highlighted fields.' : err.message)
      setFields(err.fields || {})
    } finally { setBusy(false) }
  }

  return (
    <Modal title={editing ? 'Edit supplier' : 'New supplier'} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <Field label="Name" error={fields.name}><input value={form.name} onChange={set('name')} maxLength={120} required autoFocus /></Field>
        <Field label="Service type" error={fields.service_type}>
          <select value={form.service_type} onChange={set('service_type')}>
            {Object.entries(SERVICE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        <Field label="Contact person" error={fields.contact_person}><input value={form.contact_person} onChange={set('contact_person')} maxLength={100} /></Field>
        <div className="grid2">
          <Field label="Contact number" error={fields.contact_number}><input value={form.contact_number} onChange={set('contact_number')} maxLength={30} inputMode="tel" /></Field>
          <Field label="Email" error={fields.email}><input type="email" value={form.email} onChange={set('email')} maxLength={120} /></Field>
        </div>
        <ErrorNote error={error} />
        <div className="form-actions">
          <button type="button" className="ghost" onClick={onClose}>Cancel</button>
          <button disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add supplier'}</button>
        </div>
      </form>
    </Modal>
  )
}

export default function Suppliers() {
  const [q, setQ] = useState('')
  const [type, setType] = useState('')
  const [page, setPage] = useState(1)
  const debouncedQ = useDebounced(q)

  const [rows, setRows] = useState([])
  const [meta, setMeta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [form, setForm] = useState(null)   // null | { supplier? }

  const reload = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    api.get('suppliers.php' + qs({ q: debouncedQ, service_type: type, page }))
      .then((r) => { if (!cancelled) { setRows(r.data); setMeta(r.meta); setError('') } })
      .catch((e) => { if (!cancelled) setError(e.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [debouncedQ, type, page, reloadKey])

  async function remove(s) {
    if (!confirm(`Delete supplier "${s.name}"?`)) return
    try { setError(''); await api.del(`suppliers.php?id=${s.id}`); reload() }
    catch (e) { setError(e.message) }   // 409 when the supplier still has contracts
  }

  return (
    <section>
      <div className="page-head">
        <div><h1>Suppliers</h1><p className="muted">Companies that provide internet, security guard and janitorial services.</p></div>
        <button onClick={() => setForm({})}>+ New supplier</button>
      </div>

      <div className="filters">
        <input type="search" placeholder="Search name, contact person or email…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
        <select value={type} onChange={(e) => { setType(e.target.value); setPage(1) }} aria-label="Service type">
          <option value="">All service types</option>
          {Object.entries(SERVICE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>

      <ErrorNote error={error} />
      {loading && rows.length === 0 ? <p className="muted">Loading…</p> : (
        <div className="table-wrap">
          <table className="table static">
            <thead><tr><th>Supplier</th><th>Service</th><th>Contact</th><th>Contracts</th><th></th></tr></thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.id}>
                  <td data-label="Supplier"><strong>{s.name}</strong></td>
                  <td data-label="Service">{SERVICE_LABELS[s.service_type]}</td>
                  <td data-label="Contact">{[s.contact_person, s.contact_number, s.email].filter(Boolean).join(' · ') || '—'}</td>
                  <td data-label="Contracts">{s.contracts_count}</td>
                  <td className="actions-cell">
                    <button className="ghost" onClick={() => setForm({ supplier: s })}>Edit</button>
                    <button className="ghost danger" onClick={() => remove(s)}>Delete</button>
                  </td>
                </tr>
              ))}
              {!loading && rows.length === 0 && <tr className="empty"><td colSpan="5" className="muted">No suppliers match.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <Pager meta={meta} onPage={setPage} />

      {form && <SupplierForm supplier={form.supplier} onClose={() => setForm(null)} onSaved={() => { setForm(null); reload() }} />}
    </section>
  )
}
