import { request } from './http'

async function account(path, method, fields) {
  const data = await request(path, method, fields)
  return data.user
}

export const accounts = {
  session: () => account('/auth/me'),
  register: fields => account('/auth/register', 'POST', fields),
  login: fields => account('/auth/login', 'POST', fields),
  logout: () => account('/auth/logout', 'POST'),
  profile: () => account('/users/me'),
  update: fields => account('/users/me', 'PATCH', fields),
}
