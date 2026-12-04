// One place for all calls to the PHP API.
// ALWAYS use relative paths that start with /api/ so the same code works:
//   - locally    (Vite forwards /api to XAMPP, see vite.config.js)
//   - staging    (https://<you>-dev.aws-deployhost.online/api/...)
//   - production (https://<you>.aws-deployhost.online/api/...)
// Never hard-code http://localhost/... in React code.

async function request(path, options = {}) {
  const res = await fetch(`/api/${path}`, {
    credentials: 'same-origin',            // send the PHP session cookie
    headers: { 'Content-Type': 'application/json' },
    ...options,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    // A 401 anywhere except the login call itself means the session ended.
    if (res.status === 401 && !path.startsWith('auth.php')) {
      window.dispatchEvent(new Event('auth-lost'))
    }
    const err = new Error(data.error || `Request failed (${res.status})`)
    err.status = res.status
    err.fields = data.fields || null       // per-field messages from a 422
    throw err
  }
  return data
}

// qs({ q: 'abc', page: 2, status: '' }) -> "?q=abc&page=2"  (empty values are skipped)
export function qs(params = {}) {
  const sp = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== '' && v !== null && v !== undefined && v !== false) sp.set(k, String(v))
  }
  const s = sp.toString()
  return s ? `?${s}` : ''
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
  put: (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body) }),
  del: (path) => request(path, { method: 'DELETE' }),
}
