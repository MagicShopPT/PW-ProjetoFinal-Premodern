import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const settings = { N: 131072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }

export async function hashPassword(password) {
  const salt = randomBytes(16)
  const key = await derive(password, salt, 64, settings)
  return ['scrypt', settings.N, settings.r, settings.p, salt.toString('hex'), key.toString('hex')].join('$')
}

export async function verifyPassword(password, encoded) {
  // Manter o mesmo custo para emails desconhecidos e limitar os parâmetros aceites.
  const match = /^scrypt\$131072\$8\$1\$([a-f0-9]{32})\$([a-f0-9]{128})$/.exec(encoded ?? '')
  const salt = match ? Buffer.from(match[1], 'hex') : randomBytes(16)
  const key = await derive(password, salt, 64, settings)
  return Boolean(match) && timingSafeEqual(key, Buffer.from(match[2], 'hex'))
}
