async function request(path, method = 'GET', body = {}) {
  const options = { method, credentials: 'same-origin', signal: AbortSignal.timeout(10000) }
  if (method !== 'GET') {
    options.headers = { 'Content-Type': 'application/json', 'X-PW-Request': '1' }
    options.body = JSON.stringify(body)
  }
  let response
  try {
    response = await fetch('/api' + path, options)
  } catch {
    throw new Error('Não foi possível contactar o servidor. Tente novamente.')
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    const error = new Error(data?.error || 'Não foi possível concluir o pedido.')
    error.status = response.status
    throw error
  }
  return data.user
}

export const accounts = {
  session: () => request('/auth/me'),
  register: fields => request('/auth/register', 'POST', fields),
  login: fields => request('/auth/login', 'POST', fields),
  logout: () => request('/auth/logout', 'POST'),
  profile: () => request('/users/me'),
  update: fields => request('/users/me', 'PATCH', fields),
}
