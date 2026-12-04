async function request(path, options = {}) {
  const res = await fetch(`/api/${path}`, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const fields = data.fields ? Object.entries(data.fields).map(([k,v]) => `${k}: ${v}`).join(' · ') : ''
    throw new Error(fields || data.error || `Request failed (${res.status})`)
  }
  return data
}
export const api = {
  get: path => request(path),
  post: (path, body) => request(path, { method: 'POST', body: JSON.stringify(body) }),
  put: (path, body) => request(path, { method: 'PUT', body: JSON.stringify(body) }),
  del: path => request(path, { method: 'DELETE' }),
}
