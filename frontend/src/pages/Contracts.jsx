import { useCallback, useEffect, useState } from 'react'
import { api, qs } from '../api.js'
import { Pager, StateBadge, ErrorNote, peso, fmtDate, useDebounced } from '../components/ui.jsx'
import ContractForm from '../components/ContractForm.jsx'
import ContractDetail from '../components/ContractDetail.jsx'

// Key feature: the API already sends contracts expiring within 30 days first.
// A department head only receives their own department's contracts (enforced in PHP).
export default function Contracts({ user }) {
  const isOfficer = user.role === 'procurement_officer'

  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [department, setDepartment] = useState('')
  const [expiringOnly, setExpiringOnly] = useState(false)
  const [page, setPage] = useState(1)
  const debouncedQ = useDebounced(q)

  const [rows, setRows] = useState([])
  const [meta, setMeta] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [suppliers, setSuppliers] = useState([])
  const [departments, setDepartments] = useState([])
  const [form, setForm] = useState(null)        // null | { contract? }
  const [detailId, setDetailId] = useState(null)

  const reload = useCallback(() => setReloadKey((k) => k + 1), [])

  // Lists used by the filters and the contract form
  useEffect(() => {
    api.get('departments.php').then(setDepartments).catch(() => {})
    if (isOfficer) api.get('suppliers.php?per_page=100').then((r) => setSuppliers(r.data)).catch(() => {})
  }, [isOfficer])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    api.get('contracts.php' + qs({
      q: debouncedQ, status, expiring: expiringOnly ? 1 : '', page,
      department_id: isOfficer ? department : '',
    }))
      .then((r) => { if (!cancelled) { setRows(r.data); setMeta(r.meta); setError('') } })
      .catch((e) => { if (!cancelled) setError(e.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [debouncedQ, status, department, expiringOnly, page, reloadKey, isOfficer])

  // Go back to page 1 whenever a filter changes
  const onFilter = (setter) => (e) => { setter(e.target.type === 'checkbox' ? e.target.checked : e.target.value); setPage(1) }

  const expiringCount = rows.filter((c) => c.expiry_state === 'expiring_soon').length

  return (
    <section>
      <div className="page-head">
        <div>
          <h1>Contracts</h1>
          <p className="muted">
            {isOfficer ? 'All departments' : `Your department only`} · contracts expiring within 30 days are listed first.
          </p>
        </div>
        {isOfficer && <button onClick={() => setForm({})}>+ New contract</button>}
      </div>

      {expiringCount > 0 && page === 1 && !expiringOnly && (
        <div className="alert">⏰ {expiringCount} contract{expiringCount === 1 ? ' is' : 's are'} expiring within 30 days. Renew them before the service lapses.</div>
      )}

      <div className="filters">
        <input type="search" placeholder="Search title, supplier or department…" value={q} onChange={onFilter(setQ)} />
        <select value={status} onChange={onFilter(setStatus)} aria-label="Status">
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="expired">Expired</option>
          <option value="terminated">Terminated</option>
        </select>
        {isOfficer && (
          <select value={department} onChange={onFilter(setDepartment)} aria-label="Department">
            <option value="">All departments</option>
            {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        )}
        <label className="check">
          <input type="checkbox" checked={expiringOnly} onChange={onFilter(setExpiringOnly)} /> Expiring within 30 days
        </label>
      </div>

      <ErrorNote error={error} />
      {loading && rows.length === 0 ? <p className="muted">Loading…</p> : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr><th>Contract</th><th>Supplier</th><th>Department</th><th>Ends</th><th>Amount</th><th>Status</th></tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className={`row-${c.expiry_state}`} onClick={() => setDetailId(c.id)} tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && setDetailId(c.id)}>
                  <td data-label="Contract"><strong>{c.title}</strong>{c.renewals_count > 0 && <span className="muted small"> · {c.renewals_count} renewal{c.renewals_count === 1 ? '' : 's'}</span>}</td>
                  <td data-label="Supplier">{c.supplier_name}</td>
                  <td data-label="Department">{c.department_name}</td>
                  <td data-label="Ends">{fmtDate(c.end_date)}</td>
                  <td data-label="Amount">{peso(c.amount)}</td>
                  <td data-label="Status"><StateBadge contract={c} /></td>
                </tr>
              ))}
              {!loading && rows.length === 0 && <tr className="empty"><td colSpan="6" className="muted">No contracts match.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      <Pager meta={meta} onPage={setPage} />

      {detailId && (
        <ContractDetail
          id={detailId}
          isOfficer={isOfficer}
          onClose={() => setDetailId(null)}
          onChanged={reload}
          onEdit={(contract) => setForm({ contract })}
        />
      )}
      {form && (
        <ContractForm
          contract={form.contract}
          suppliers={suppliers}
          departments={departments}
          onClose={() => setForm(null)}
          onSaved={() => { setForm(null); reload(); }}
        />
      )}
    </section>
  )
}
