export function validBody(body) {
  return body !== null && typeof body === 'object' && !Array.isArray(body)
}

export function cleanName(value) {
  if (typeof value !== 'string') return null
  const name = value.normalize('NFC').trim()
  if (!name || name.length > 60 || !/^[\p{L}][\p{L}\p{M} .’'-]*$/u.test(name)) return null
  return name
}

export function cleanEmail(value) {
  if (typeof value !== 'string') return null
  const email = value.trim().toLowerCase()
  if (email.length > 254 || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[a-z0-9.-]+$/.test(email)) return null
  const [local, domain] = email.split('@')
  const labels = domain.split('.')
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..') || labels.length < 2) return null
  if (labels.some(label => !label || label.length > 63 || label.startsWith('-') || label.endsWith('-'))) return null
  return email
}

export function validPassword(value) {
  return typeof value === 'string' && value.trim().length > 0 && value.length >= 12 && value.length <= 128
}
