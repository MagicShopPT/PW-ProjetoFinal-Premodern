export async function checkHealth(signal) {
  const response = await fetch('/api/health', { signal, cache: 'no-store' })
  if (!response.ok) return false

  const data = await response.json()
  return data.status === 'ok' && data.service === 'premodern-api'
}
