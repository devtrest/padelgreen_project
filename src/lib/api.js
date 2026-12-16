// Calls to the booking server (public/api/). Cookies carry the staff and player sessions.
export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

export async function api(path, body) {
  let res
  try {
    res = await fetch(`/api/${path}`, body === undefined
      ? { credentials: 'same-origin', cache: 'no-store' }
      : { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' }, body: JSON.stringify(body) })
  } catch {
    throw new ApiError('No connection. Check your internet and try again.', 0)
  }
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) throw new ApiError(data?.error || 'The booking system is not responding. Please try again.', res.status)
  return data
}

// for a request that must still go out while the page is closing
export function releaseHold(id) {
  return fetch('/api/holds/release', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'fetch' }, body: JSON.stringify({ id }) }).catch(() => {})
}
