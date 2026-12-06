import { useEffect, useState } from 'react'
import { api } from './api.js'
import Login from './pages/Login.jsx'
import Contracts from './pages/Contracts.jsx'
import Suppliers from './pages/Suppliers.jsx'
import Renewals from './pages/Renewals.jsx'

const isStaging = window.location.hostname.includes('-dev.')

// What each role may open. React only hides things; every PHP endpoint checks the role again.
const PAGES = {
  procurement_officer: [
    { id: 'contracts', label: 'Contracts' },
    { id: 'suppliers', label: 'Suppliers' },
    { id: 'renewals', label: 'Renewals' },
  ],
  department_head: [{ id: 'contracts', label: 'Contracts' }],
}
const ROLE_LABEL = { procurement_officer: 'Procurement officer', department_head: 'Department head' }

export default function App() {
  const [user, setUser] = useState(undefined)   // undefined = still checking the session, null = logged out
  const [view, setView] = useState('contracts')

  // Is there already a PHP session?
  useEffect(() => {
    api.get('auth.php').then((r) => setUser(r.user)).catch(() => setUser(null))
  }, [])

  // api.js fires this when any call comes back 401 (session ended)
  useEffect(() => {
    const onLost = () => setUser(null)
    window.addEventListener('auth-lost', onLost)
    return () => window.removeEventListener('auth-lost', onLost)
  }, [])

  async function logout() {
    try { await api.del('auth.php') } catch { /* the session is gone either way */ }
    setUser(null)
    setView('contracts')
  }

  const banner = isStaging && <div className="staging">STAGING: this is your dev branch, not the released version</div>

  if (user === undefined) return <main className="wrap">{banner}<p className="muted">Loading…</p></main>
  if (user === null) return <>{banner}<Login onLoggedIn={(u) => { setUser(u); setView('contracts') }} /></>

  const pages = PAGES[user.role] ?? PAGES.department_head
  const current = pages.some((p) => p.id === view) ? view : 'contracts'

  return (
    <>
      {banner}
      <header className="topbar">
        <div className="brand">KontrataLumina</div>
        <nav>
          {pages.map((p) => (
            <button key={p.id} className={`tab${current === p.id ? ' active' : ''}`} onClick={() => setView(p.id)}>{p.label}</button>
          ))}
        </nav>
        <div className="who">
          <span><strong>{user.name}</strong><br /><span className="muted small">{ROLE_LABEL[user.role]}</span></span>
          <button className="ghost" onClick={logout}>Log out</button>
        </div>
      </header>
      <main className="wrap">
        {current === 'contracts' && <Contracts user={user} />}
        {current === 'suppliers' && <Suppliers />}
        {current === 'renewals' && <Renewals />}
      </main>
    </>
  )
}
