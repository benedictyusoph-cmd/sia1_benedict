import React, { useEffect, useMemo, useState } from 'react'
import { api } from './api'
import './App.css'

const demoAccounts = [
  { label: 'Procurement Officer', email: 'officer@kontratalumina.test', password: 'officer@123', role: 'Full access' },
  { label: 'Office of the Mayor', email: 'head.mayor@kontratalumina.test', password: 'head@123', role: 'View only' },
  { label: 'General Services Office', email: 'head.gso@kontratalumina.test', password: 'head@123', role: 'View only' },
  { label: 'Municipal Health Office', email: 'head.mho@kontratalumina.test', password: 'head@123', role: 'View only' },
  { label: 'Public Safety Office', email: 'head.pso@kontratalumina.test', password: 'head@123', role: 'View only' },
]
const money = n => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', maximumFractionDigits: 2 }).format(Number(n || 0))
const pretty = s => String(s || '').replaceAll('_',' ').replace(/\b\w/g, c => c.toUpperCase())
const today = () => new Date().toISOString().slice(0,10)
const blankSupplier = { name:'', service_type:'internet', contact_person:'', contact_number:'', email:'' }
const blankContract = { supplier_id:'', department_id:'', title:'', start_date:today(), end_date:'', amount:'', status:'active' }
const blankRenewal = { contract_id:'', renewed_on:today(), new_end_date:'', amount:'', remarks:'' }

function Login({ onLogin }) {
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const submit = async e => {
    e.preventDefault(); setError(''); setBusy(true)
    try { const result = await api.post('auth.php',{email,password}); onLogin(result.user) }
    catch(err) { setError(err.message || 'Unable to sign in. Check your details and try again.') }
    finally { setBusy(false) }
  }
  return <main className="login-shell">
    <div className="nebula nebula-one"/><div className="nebula nebula-two"/>
    <section className="login-card">
      <img className="login-logo" src="/kontratalumina-logo.webp" alt="KontrataLumina logo"/>
      <div className="eyebrow"><span/> MUNICIPAL CONTRACT MANAGEMENT</div>
      <h1>Welcome back</h1><p className="muted login-intro">Sign in to track, manage, and renew your contracts.</p>
      <form onSubmit={submit} className="login-form">
        <label>Email address</label><input type="email" autoComplete="username" placeholder="name@municipality.gov.ph" value={email} onChange={e=>setEmail(e.target.value)} required/>
        <label>Password</label><input type="password" autoComplete="current-password" placeholder="Enter your password" value={password} onChange={e=>setPassword(e.target.value)} required/>
        {error && <div className="error-banner">{error}</div>}
        <button className="primary-btn sign-in" disabled={busy}>{busy?'Signing in…':'Sign In'} <span>→</span></button>
      </form>
      <div className="demo-box">
        <div className="demo-heading"><span className="demo-icon">✦</span><div><b>Demo Access</b><small>Choose a sample account to fill the login form</small></div></div>
        <div className="demo-list">{demoAccounts.map(a=><button type="button" key={a.email} className="demo-account" onClick={()=>{setEmail(a.email);setPassword(a.password);setError('')}}><span><b>{a.label}</b><small>{a.email}</small></span><em>{a.role}</em></button>)}</div>
      </div>
      <div className="login-footer"><span>SECURE PROCUREMENT WORKSPACE</span><b>Developed by Benedict Gamba</b></div>
    </section>
    <div className="login-caption">KONTRATALUMINA <span>•</span> TRACK. MANAGE. RENEW.</div>
  </main>
}

function Modal({ title, onClose, children, wide=false }) {
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><section className={`modal ${wide?'wide':''}`}><header className="modal-head"><div><div className="eyebrow">KONTRATALUMINA</div><h2>{title}</h2></div><button className="icon-btn" onClick={onClose}>×</button></header>{children}</section></div>
}
function Field({label,children}) { return <label className="field"><span>{label}</span>{children}</label> }

export default function App() {
  const [user,setUser] = useState(null)
  const [checking,setChecking] = useState(true)
  const [page,setPage] = useState('dashboard')
  const [contracts,setContracts] = useState([])
  const [suppliers,setSuppliers] = useState([])
  const [departments,setDepartments] = useState([])
  const [renewals,setRenewals] = useState([])
  const [loading,setLoading] = useState(false)
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const [query,setQuery] = useState('')
  const [modal,setModal] = useState(null)
  const [editing,setEditing] = useState(null)
  const [form,setForm] = useState({})
  const [saving,setSaving] = useState(false)
  const officer = user?.role === 'procurement_officer'
  const nav = [
    {id:'dashboard',label:'Overview',icon:'⌂'},
    {id:'contracts',label:'Contracts',icon:'▤'},
    ...(officer?[{id:'suppliers',label:'Suppliers',icon:'♧'}]:[]),
    {id:'renewals',label:'Renewals',icon:'↻'},
    {id:'departments',label:'Departments',icon:'▦'},
  ]
  const load = async () => {
    setLoading(true); setError('')
    try {
      const [c,d] = await Promise.all([api.get('contracts.php'),api.get('departments.php')])
      setContracts(c.data || c); setDepartments(d || [])
      if (officer) {
        const s = await api.get('suppliers.php'); setSuppliers(s.data || s)
      }
      const r = await api.get('renewals.php'); setRenewals(r.data || r)
    } catch(e) { setError(e.message) }
    finally { setLoading(false) }
  }
  useEffect(()=>{ api.get('auth.php').then(r=>setUser(r.user)).catch(()=>{}).finally(()=>setChecking(false)) },[])
  useEffect(()=>{ if(user) load() },[user])
  useEffect(()=>{ if(notice){const t=setTimeout(()=>setNotice(''),3500);return()=>clearTimeout(t)} },[notice])
  const expiring = contracts.filter(c=>c.expiry_state==='expiring_soon')
  const expired = contracts.filter(c=>c.expiry_state==='expired')
  const active = contracts.filter(c=>c.status==='active')
  const filteredContracts = useMemo(()=>contracts.filter(c=>[c.title,c.supplier_name,c.department_name,c.status].join(' ').toLowerCase().includes(query.toLowerCase())),[contracts,query])
  const filteredSuppliers = useMemo(()=>suppliers.filter(s=>[s.name,s.service_type,s.contact_person,s.email].join(' ').toLowerCase().includes(query.toLowerCase())),[suppliers,query])
  const filteredRenewals = useMemo(()=>renewals.filter(r=>{const c=contracts.find(x=>x.id===r.contract_id);return [c?.title,c?.supplier_name,r.remarks,r.new_end_date].join(' ').toLowerCase().includes(query.toLowerCase())}),[renewals,contracts,query])
  const logout = async()=>{try{await api.del('auth.php')}catch{} setUser(null);setContracts([]);setSuppliers([]);setRenewals([]);setPage('dashboard')}
  const openCreate = type => {setEditing(null);setForm(type==='supplier'?{...blankSupplier}:type==='contract'?{...blankContract}: {...blankRenewal});setModal(type)}
  const openEdit = (type,item) => {setEditing(item);setForm({...item, supplier_id:String(item.supplier_id||''),department_id:String(item.department_id||''),contract_id:String(item.contract_id||'')});setModal(type)}
  const setVal = (k,v)=>setForm(old=>({...old,[k]:v}))
  const save = async e => {
    e.preventDefault(); setSaving(true)
    try {
      let path=modal==='supplier'?'suppliers.php':modal==='contract'?'contracts.php':'renewals.php'
      let body={...form}
      if(modal==='contract'){body.supplier_id=Number(body.supplier_id);body.department_id=Number(body.department_id);body.amount=Number(body.amount)}
      if(modal==='renewal'){body.contract_id=Number(body.contract_id);body.amount=Number(body.amount)}
      if(modal==='supplier'){body.contact_person=body.contact_person||null;body.contact_number=body.contact_number||null;body.email=body.email||null}
      if(editing) await api.put(`${path}?id=${editing.id}`,body); else await api.post(path,body)
      setModal(null);setNotice(`${pretty(modal)} ${editing?'updated':'created'} successfully.`);await load()
    }catch(e){setError(e.message)}finally{setSaving(false)}
  }
  const remove = async(type,item) => {
    if(!window.confirm(`Delete this ${type}? This action cannot be undone.`))return
    try {await api.del(`${type==='supplier'?'suppliers':type==='contract'?'contracts':'renewals'}.php?id=${item.id}`);setNotice(`${pretty(type)} deleted.`);await load()}
    catch(e){setError(e.message)}
  }
  if(checking) return <div className="checking"><div className="spinner"/>Checking your session…</div>
  if(!user) return <Login onLogin={setUser}/>
  const title = nav.find(n=>n.id===page)?.label || 'Overview'
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><img src="/kontratalumina-logo.webp" alt=""/><div><b>Kontrata<span>Lumina</span></b><small>CONTRACT EXPIRY TRACKER</small></div></div>
      <div className="side-label">WORKSPACE</div>
      <nav>{nav.map(n=><button key={n.id} className={`nav-item ${page===n.id?'active':''}`} onClick={()=>{setPage(n.id);setQuery('')}}><span className="nav-icon">{n.icon}</span>{n.label}{n.id==='contracts'&&expiring.length>0&&<i>{expiring.length}</i>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="sidebar-note"><span className="pulse"/> <div><b>Renewal watch</b><small>30-day expiry alerts active</small></div></div><div className="side-credit">Developed by <b>Benedict Gamba</b></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="mobile-brand">Kontrata<span>Lumina</span></div><div className="crumb">Workspace <span>/</span> {title}</div><div className="top-actions"><div className="user-chip"><div className="avatar">{(user.name||'U').slice(0,1).toUpperCase()}</div><div><b>{user.name}</b><small>{pretty(user.role)}</small></div></div><button className="logout-btn" onClick={logout}>↪ <span>Logout</span></button></div></header>
      <div className="content">
        {error&&<div className="error-banner page-error">{error}<button onClick={()=>setError('')}>×</button></div>}
        {notice&&<div className="success-banner">{notice}</div>}
        {page==='dashboard'&&<><div className="page-intro"><div><div className="eyebrow">PROCUREMENT CONTROL CENTER</div><h1>Good day, {user.name?.split(' ')[0]||'there'} <span className="wave">✦</span></h1><p>Keep every service agreement visible, organized, and renewed on time.</p></div><button className="outline-btn" onClick={load}>↻ Refresh data</button></div>
          <div className="stat-grid">
            <Stat label="Total contracts" value={contracts.length} detail="Across your accessible departments" icon="▤" color="cyan"/>
            <Stat label="Expiring in 30 days" value={expiring.length} detail="Prioritize these renewals" icon="◷" color="pink"/>
            <Stat label="Active contracts" value={active.length} detail="Currently in service" icon="✓" color="teal"/>
            <Stat label="Expired contracts" value={expired.length} detail="Require attention" icon="!" color="purple"/>
          </div>
          <section className="panel"><div className="panel-head"><div><h2>Priority renewal watch</h2><p>Contracts nearing their end date appear first.</p></div><button className="text-btn" onClick={()=>setPage('contracts')}>View all contracts →</button></div>
            <ContractTable rows={[...contracts].sort((a,b)=>(a.days_left??9999)-(b.days_left??9999)).slice(0,6)} onEdit={x=>openEdit('contract',x)} onDelete={x=>remove('contract',x)} officer={officer}/>
            {!contracts.length&&!loading&&<Empty text="No contracts found yet."/>}
          </section>
          <div className="bottom-grid">{officer&&<section className="panel"><div className="panel-head"><div><h2>Service coverage</h2><p>Contracts by service type</p></div></div><div className="service-list">{['internet','security_guard','janitorial','other'].map(type=>{const count=contracts.filter(c=>suppliers.some(s=>s.id===c.supplier_id&&s.service_type===type)).length;return <div className="service-row" key={type}><span>{pretty(type)}</span><div className="bar"><i style={{width:`${contracts.length?count/contracts.length*100:0}%`}}/></div><b>{count}</b></div>})}</div></section>}<section className="panel"><div className="panel-head"><div><h2>System access</h2><p>Your current permissions</p></div></div><div className="access-card"><span className="access-icon">{officer?'✦':'◉'}</span><div><b>{pretty(user.role)}</b><p>{officer?'Full CRUD access to suppliers, contracts, and renewals.':'View-only access to your department contracts and renewal history.'}</p></div></div></section></div>
        </>}
        {page==='contracts'&&<><PageHeading eyebrow="AGREEMENT REGISTER" title="Contracts" desc="Monitor contract dates, values, status, and renewal history." officer={officer} onAdd={()=>openCreate('contract')} addLabel="New contract"/><div className="toolbar"><Search value={query} onChange={setQuery} placeholder="Search title, supplier, department…"/><span>{filteredContracts.length} records</span></div><section className="panel table-panel"><ContractTable rows={filteredContracts} onEdit={x=>openEdit('contract',x)} onDelete={x=>remove('contract',x)} officer={officer}/>{!filteredContracts.length&&<Empty text="No matching contracts."/>}</section></>}
        {page==='suppliers'&&officer&&<><PageHeading eyebrow="PARTNER DIRECTORY" title="Suppliers" desc="Manage service providers and their contact information." officer onAdd={()=>openCreate('supplier')} addLabel="Add supplier"/><div className="toolbar"><Search value={query} onChange={setQuery} placeholder="Search suppliers…"/><span>{filteredSuppliers.length} records</span></div><section className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>Supplier</th><th>Service type</th><th>Contact person</th><th>Contact details</th><th>Contracts</th><th>Actions</th></tr></thead><tbody>{filteredSuppliers.map(s=><tr key={s.id}><td><b>{s.name}</b><small className="subline">SUP-{String(s.id).padStart(4,'0')}</small></td><td><span className="tag">{pretty(s.service_type)}</span></td><td>{s.contact_person||'—'}</td><td>{s.email||'—'}<small className="subline">{s.contact_number||''}</small></td><td>{s.contracts_count}</td><td><Actions onEdit={()=>openEdit('supplier',s)} onDelete={()=>remove('supplier',s)}/></td></tr>)}</tbody></table></div>{!filteredSuppliers.length&&<Empty text="No suppliers found."/>}</section></>}
        {page==='renewals'&&<><PageHeading eyebrow="RENEWAL HISTORY" title="Renewals" desc="Track contract extensions and preserve a clear renewal history." officer={officer} onAdd={()=>openCreate('renewal')} addLabel="Record renewal"/><div className="toolbar"><Search value={query} onChange={setQuery} placeholder="Search contract or renewal notes…"/><span>{filteredRenewals.length} records</span></div><section className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>Contract</th><th>Renewed on</th><th>Previous end</th><th>New end date</th><th>Amount</th><th>Remarks</th><th>Actions</th></tr></thead><tbody>{filteredRenewals.map(r=>{const c=contracts.find(x=>x.id===r.contract_id);return <tr key={r.id}><td><b>{c?.title||`Contract #${r.contract_id}`}</b><small className="subline">{c?.supplier_name||''}</small></td><td>{r.renewed_on}</td><td>{r.previous_end_date}</td><td>{r.new_end_date}</td><td>{money(r.amount)}</td><td className="remarks">{r.remarks||'—'}</td><td>{officer?<Actions onEdit={()=>openEdit('renewal',r)} onDelete={()=>remove('renewal',r)}/>:<span className="tag readonly">View only</span>}</td></tr>})}</tbody></table></div>{!filteredRenewals.length&&<Empty text="No renewal history found."/>}</section></>}
        {page==='departments'&&<><PageHeading eyebrow="ORGANIZATION" title="Departments" desc="Departments connected to procurement contracts."/><div className="department-grid">{departments.map(d=><div className="department-card" key={d.id}><span className="dept-icon">▦</span><div><b>{d.name}</b><small>{contracts.filter(c=>c.department_id===d.id).length} visible contracts</small></div></div>)}</div></>}
        {loading&&<div className="loading-line"><span className="spinner small"/> Syncing records…</div>}
      </div>
      <footer className="app-footer"><span>© {new Date().getFullYear()} KontrataLumina</span><span>Timely contracts. Uninterrupted services.</span></footer>
    </main>
    {modal&&<Modal title={`${editing?'Edit':'Add'} ${pretty(modal)}`} onClose={()=>setModal(null)} wide><form className="record-form" onSubmit={save}>
      {modal==='supplier'&&<><Field label="Supplier name"><input value={form.name||''} onChange={e=>setVal('name',e.target.value)} required maxLength="120"/></Field><Field label="Service type"><select value={form.service_type||'internet'} onChange={e=>setVal('service_type',e.target.value)}><option value="internet">Internet</option><option value="security_guard">Security guard</option><option value="janitorial">Janitorial</option><option value="other">Other</option></select></Field><Field label="Contact person"><input value={form.contact_person||''} onChange={e=>setVal('contact_person',e.target.value)}/></Field><Field label="Contact number"><input value={form.contact_number||''} onChange={e=>setVal('contact_number',e.target.value)}/></Field><Field label="Email"><input type="email" value={form.email||''} onChange={e=>setVal('email',e.target.value)}/></Field></>}
      {modal==='contract'&&<><Field label="Contract title"><input value={form.title||''} onChange={e=>setVal('title',e.target.value)} required maxLength="150"/></Field><Field label="Supplier"><select value={form.supplier_id||''} onChange={e=>setVal('supplier_id',e.target.value)} required><option value="">Select supplier</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></Field><Field label="Department"><select value={form.department_id||''} onChange={e=>setVal('department_id',e.target.value)} required><option value="">Select department</option>{departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></Field><Field label="Start date"><input type="date" value={form.start_date||''} onChange={e=>setVal('start_date',e.target.value)} required/></Field><Field label="End date"><input type="date" value={form.end_date||''} onChange={e=>setVal('end_date',e.target.value)} required/></Field><Field label="Contract amount (PHP)"><input type="number" min="0" step=".01" value={form.amount??''} onChange={e=>setVal('amount',e.target.value)} required/></Field><Field label="Status"><select value={form.status||'active'} onChange={e=>setVal('status',e.target.value)}><option value="active">Active</option><option value="expired">Expired</option><option value="terminated">Terminated</option></select></Field></>}
      {modal==='renewal'&&<><Field label="Contract"><select value={form.contract_id||''} onChange={e=>setVal('contract_id',e.target.value)} required><option value="">Select contract</option>{contracts.filter(c=>c.status!=='terminated').map(c=><option key={c.id} value={c.id}>{c.title} — {c.supplier_name} (ends {c.end_date})</option>)}</select></Field><Field label="Renewed on"><input type="date" value={form.renewed_on||today()} onChange={e=>setVal('renewed_on',e.target.value)} required/></Field><Field label="New end date"><input type="date" value={form.new_end_date||''} onChange={e=>setVal('new_end_date',e.target.value)} required/></Field><Field label="Renewal amount (PHP)"><input type="number" min="0" step=".01" value={form.amount??''} onChange={e=>setVal('amount',e.target.value)} required/></Field><Field label="Remarks"><textarea rows="3" maxLength="500" value={form.remarks||''} onChange={e=>setVal('remarks',e.target.value)}/></Field><p className="form-hint">The new end date must be later than the contract’s current end date. The previous end date is recorded by the server.</p></>}
      <div className="modal-actions"><button type="button" className="outline-btn" onClick={()=>setModal(null)}>Cancel</button><button className="primary-btn" disabled={saving}>{saving?'Saving…':editing?'Save changes':'Create record'}</button></div>
    </form></Modal>}
  </div>
}
function Stat({label,value,detail,icon,color}){return <div className="stat-card"><div className={`stat-icon ${color}`}>{icon}</div><div className="stat-label">{label}</div><div className="stat-value">{value}</div><div className="stat-detail">{detail}</div></div>}
function PageHeading({eyebrow,title,desc,officer,onAdd,addLabel}){return <div className="page-intro"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{desc}</p></div>{officer&&<button className="primary-btn" onClick={onAdd}>＋ {addLabel}</button>}</div>}
function Search({value,onChange,placeholder}){return <div className="search-box"><span>⌕</span><input value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/></div>}
function Actions({onEdit,onDelete}){return <div className="actions"><button title="Edit" onClick={onEdit}>✎</button><button title="Delete" onClick={onDelete}>⌫</button></div>}
function Empty({text}){return <div className="empty-state"><span>✧</span><b>{text}</b><small>Records will appear here when available.</small></div>}
function ContractTable({rows,onEdit,onDelete,officer}){return <div className="table-wrap"><table><thead><tr><th>Contract</th><th>Supplier / Department</th><th>End date</th><th>Days left</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>{rows.map(c=><tr key={c.id} className={c.expiry_state==='expiring_soon'?'urgent-row':''}><td><b>{c.title}</b><small className="subline">CON-{String(c.id).padStart(4,'0')}</small></td><td>{c.supplier_name}<small className="subline">{c.department_name}</small></td><td>{c.end_date}</td><td><span className={`days ${c.days_left<0?'late':c.days_left<=30?'soon':''}`}>{c.days_left<0?`${Math.abs(c.days_left)} days overdue`:c.days_left===0?'Due today':`${c.days_left} days`}</span></td><td>{money(c.amount)}</td><td><Status state={c.expiry_state||c.status}/></td><td>{officer?<Actions onEdit={()=>onEdit(c)} onDelete={()=>onDelete(c)}/>:<span className="tag readonly">View only</span>}</td></tr>)}</tbody></table></div>}
function Status({state}){return <span className={`status ${state}`}>{pretty(state==='expiring_soon'?'Expiring soon':state)}</span>}
