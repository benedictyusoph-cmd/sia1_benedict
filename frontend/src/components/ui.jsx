import { useEffect, useState } from 'react'

export const SERVICE_LABELS = {
  internet: 'Internet',
  security_guard: 'Security guard',
  janitorial: 'Janitorial',
  other: 'Other',
}

export const peso = (n) =>
  new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format(Number(n) || 0)

// "2026-12-04" -> "Dec 4, 2026" (built from the parts so the time zone cannot shift the day)
export function fmtDate(d) {
  if (!d) return ''
  const [y, m, day] = d.split('-').map(Number)
  return new Date(y, m - 1, day).toLocaleDateString('en-PH', { year: 'numeric', month: 'short', day: 'numeric' })
}

export function todayISO() {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms)
    return () => clearTimeout(t)
  }, [value, ms])
  return v
}

export function Modal({ title, onClose, children, wide = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button type="button" className="ghost icon" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

export function Field({ label, error, children }) {
  return (
    <label className="field">
      <span className="label">{label}</span>
      {children}
      {error && <span className="field-error">{error}</span>}
    </label>
  )
}

export function Pager({ meta, onPage }) {
  if (!meta || meta.total_pages <= 1) return null
  return (
    <div className="pager">
      <button className="ghost" disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>← Prev</button>
      <span className="muted">Page {meta.page} of {meta.total_pages} · {meta.total} records</span>
      <button className="ghost" disabled={meta.page >= meta.total_pages} onClick={() => onPage(meta.page + 1)}>Next →</button>
    </div>
  )
}

// Colored label for a contract: terminated / expired / expiring soon / active
export function StateBadge({ contract }) {
  const { expiry_state: state, days_left: days } = contract
  if (state === 'terminated') return <span className="badge gray">Terminated</span>
  if (state === 'expired') return <span className="badge red">Expired {Math.abs(days)}d ago</span>
  if (state === 'expiring_soon') {
    return <span className="badge amber">{days === 0 ? 'Expires today' : `${days} day${days === 1 ? '' : 's'} left`}</span>
  }
  return <span className="badge green">Active · {days}d left</span>
}

export function ErrorNote({ error }) {
  return error ? <p className="error" role="alert">⚠ {error}</p> : null
}
