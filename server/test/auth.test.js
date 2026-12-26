import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { createApp } from '../app.js'
import { openDatabase } from '../db/connection.js'
import { initialize } from '../db/init.js'
import { createDemoAccounts } from '../db/demo.js'
import { MAX_SESSIONS, parseSessionSecret, requireRole, sessionStore } from '../middleware/session.js'

const origin = 'http://127.0.0.1:5173'
const password = () => randomBytes(18).toString('base64url')
const registration = () => ({
  firstName: 'Cliente', lastName: 'Exemplo', email: 'conta@example.invalid', password: password(),
})

async function fixture(t, secure = false) {
  const db = openDatabase(':memory:')
  initialize(db)
  let time = Date.now()
  const secret = parseSessionSecret(randomBytes(32).toString('hex'))
  const app = createApp({ db, origin, secure, secret, now: () => time })
  const server = app.listen(0, '127.0.0.1')
  t.after(() => {
    server.close()
    app.locals.sessions.close()
    db.close()
  })
  await once(server, 'listening')
  const base = 'http://127.0.0.1:' + server.address().port + '/api'

  async function send(path, method = 'GET', body = {}, cookie = '', headers = {}) {
    const response = await fetch(base + path, {
      method,
      headers: { Origin: origin, 'X-PW-Request': '1', 'Content-Type': 'application/json', Cookie: cookie, ...headers },
      body: method === 'GET' ? undefined : JSON.stringify(body),
    })
    const json = await response.json()
    assert.doesNotMatch(JSON.stringify(json), /password|scrypt\$|stack|SQLITE_|token/i)
    assert.equal(response.headers.get('access-control-allow-origin'), null)
    const setCookie = response.headers.get('set-cookie') || ''
    return { status: response.status, json, headers: response.headers, cookie: setCookie.split(';')[0] }
  }
  return { db, send, sessions: app.locals.sessions, advance: ms => { time += ms } }
}

test('SESSION_SECRET aceita a chave aleatória de 32 bytes em hexadecimal', () => {
  const bytes = randomBytes(32)
  assert.ok(parseSessionSecret(bytes.toString('hex')).equals(bytes))
  assert.ok(parseSessionSecret(bytes.toString('hex').toUpperCase()).equals(bytes))
})

const invalidSecrets = [
  ['ausente', undefined],
  ['vazio', ''],
  ['demasiado curto', randomBytes(31).toString('hex')],
  ['demasiado longo', randomBytes(33).toString('hex')],
  ['apenas espaços', ' '.repeat(64)],
  ['espaço num valor de comprimento correto', randomBytes(32).toString('hex').slice(1) + ' '],
  ['caráter não hexadecimal', randomBytes(32).toString('hex').slice(1) + 'g'],
  ['caráter repetido', 'a'.repeat(64)],
  ['bloco duplicado', randomBytes(16).toString('hex').repeat(2)],
  ['sequência crescente', Buffer.from(Array.from({ length: 32 }, (_, i) => i)).toString('hex')],
  ['sequência decrescente', Buffer.from(Array.from({ length: 32 }, (_, i) => 255 - i)).toString('hex')],
]

for (const [label, value] of invalidSecrets) {
  test('SESSION_SECRET recusado: ' + label, () => {
    assert.throws(() => parseSessionSecret(value), /SESSION_SECRET/)
  })
}

test('registo, autenticação e perfil', async t => {
  const { db, send, advance } = await fixture(t)
  const fields = registration()
  const login = { email: fields.email, password: fields.password }
  const register = data => send('/auth/register', 'POST', data)
  const enter = (data, cookie) => send('/auth/login', 'POST', data, cookie)
  let cookie

  await t.test('registo válido com email normalizado e dados públicos', async () => {
    const result = await register({ ...fields, email: ' CONTA@EXAMPLE.INVALID ' })
    assert.equal(result.status, 201)
    assert.equal(result.json.user.email, fields.email)
    assert.deepEqual(Object.keys(result.json.user).sort(), ['email', 'first_name', 'id', 'last_name', 'role'])
  })

  await t.test('email duplicado, incluindo diferenças de capitalização', async () => {
    assert.equal((await register({ ...fields, email: fields.email.toUpperCase() })).status, 409)
  })

  await t.test('rejeita dados inválidos, incluindo objetos, limites e nomes vazios', async () => {
    for (const bad of [{ firstName: ' ' }, { lastName: 1 }, { email: 'invalido' },
      { email: 'a@-exemplo.invalid' }, { password: 'x' }, { password: {} },
      { password: 'x'.repeat(129) }, { firstName: 'a'.repeat(61) }]) {
      assert.equal((await register({ ...fields, ...bad })).status, 400)
    }
  })

  await t.test('não aceita perfis privilegiados e usa hashes scrypt com sais distintos', async () => {
    const second = await register({ ...fields, email: 'outra@example.invalid', role: 'seller', id: 100 })
    assert.equal(second.json.user.role, 'buyer')
    assert.notEqual(second.json.user.id, 100)
    const hashes = db.prepare('SELECT password_hash FROM users').pluck().all()
    assert.equal(hashes.length, 2)
    assert.notEqual(hashes[0], hashes[1])
    for (const hash of hashes) {
      assert.match(hash, /^scrypt\$131072\$8\$1\$[a-f0-9]{32}\$[a-f0-9]{128}$/)
      assert.ok(!hash.includes(fields.password))
    }
  })

  await t.test('login errado e conta inexistente têm o mesmo erro', async () => {
    const wrong = await enter({ ...login, password: password() })
    const missing = await enter({ ...login, email: 'outra-ausente@example.invalid' })
    assert.equal(wrong.status, 401)
    assert.equal(missing.status, 401)
    assert.deepEqual(wrong.json, missing.json)
    assert.equal(wrong.cookie, '')
  })

  await t.test('login válido, cookie e sessão sem cache', async () => {
    const result = await enter(login)
    assert.equal(result.status, 200)
    cookie = result.cookie
    const header = result.headers.get('set-cookie')
    for (const flag of ['HttpOnly', 'SameSite=Strict', 'Path=/', 'Max-Age=3600']) assert.ok(header.includes(flag))
    assert.equal(result.headers.get('x-powered-by'), null)
    assert.ok(result.headers.has('content-security-policy'))
    assert.equal(result.headers.get('cache-control'), 'no-store')
    assert.equal((await send('/auth/me', 'GET', {}, cookie)).json.user.email, login.email)
    assert.equal((await send('/users/me', 'GET', {}, cookie)).json.user.role, 'buyer')
  })

  await t.test('sem sessão ou com cookie adulterado recebe 401', async () => {
    assert.equal((await send('/auth/me')).status, 401)
    assert.equal((await send('/users/me')).status, 401)
    assert.equal((await send('/users/me', 'PATCH', { firstName: 'Teste' })).status, 401)
    const altered = cookie.replace(/=./, match => match === '=a' ? '=b' : '=a')
    assert.equal((await send('/auth/me', 'GET', {}, altered)).status, 401)
  })

  await t.test('alteração de nomes só afeta o próprio utilizador', async () => {
    const name = "D'Exemplo"
    const result = await send('/users/me', 'PATCH', { firstName: name, lastName: 'Teste' }, cookie)
    assert.equal(result.status, 200)
    assert.equal(result.json.user.first_name, name)
    assert.equal((await send('/auth/me', 'GET', {}, cookie)).json.user.last_name, 'Teste')
    assert.equal((await send('/users/me', 'PATCH', { firstName: ' ' }, cookie)).status, 400)
  })

  await t.test('impede atribuição de perfil, seleção de outra conta e alteração de campos reservados', async () => {
    for (const forbidden of [{ role: 'seller' }, { id: 2 }, { email: fields.email },
      { password_hash: password() }, { created_at: 'agora' }, { admin: true }]) {
      assert.equal((await send('/users/me', 'PATCH', { firstName: 'Mudado', ...forbidden }, cookie)).status, 403)
    }
    assert.equal((await send('/users/2', 'PATCH', { firstName: 'Mudado' }, cookie)).status, 404)
    assert.equal(db.prepare("SELECT count(*) FROM users WHERE first_name = 'Mudado' OR role = 'seller'").pluck().get(), 0)
  })

  await t.test('origem externa, origem ausente e cabeçalho em falta impedem escritas', async () => {
    for (const path of ['/auth/register', '/auth/login', '/auth/logout', '/users/me']) {
      const method = path === '/users/me' ? 'PATCH' : 'POST'
      for (const headers of [{ Origin: 'https://exemplo.invalid' }, { Origin: '' }, { 'X-PW-Request': '' }]) {
        assert.equal((await send(path, method, fields, cookie, headers)).status, 403)
      }
    }
    assert.equal((await send('/auth/me', 'GET', {}, cookie)).status, 200)
  })

  await t.test('novo login roda a sessão, logout revoga o cookie anterior no servidor', async () => {
    const next = await enter(login, cookie)
    assert.equal(next.status, 200)
    assert.notEqual(next.cookie, cookie)
    assert.equal((await send('/auth/me', 'GET', {}, cookie)).status, 401)
    const result = await send('/auth/logout', 'POST', {}, next.cookie)
    assert.equal(result.status, 200)
    assert.match(result.headers.get('set-cookie'), /Expires=Thu, 01 Jan 1970/)
    assert.equal((await send('/users/me', 'GET', {}, next.cookie)).status, 401)
  })

  await t.test('expiração é aplicada pelo servidor', async () => {
    const session = await enter(login)
    assert.equal(session.status, 200)
    advance(3600000)
    assert.equal((await send('/auth/me', 'GET', {}, session.cookie)).status, 401)
  })

  await t.test('limite por email e recuperação após 15 minutos', async () => {
    for (let i = 0; i < 5; i++) {
      assert.equal((await enter({ ...login, password: password() })).status, 401)
    }
    const blocked = await enter({ ...login, email: login.email.toUpperCase() })
    assert.equal(blocked.status, 429)
    assert.ok(blocked.headers.has('retry-after'))
    advance(900000)
    assert.equal((await enter(login)).status, 200)
  })
})

test('a API recusa pedidos sem JSON e mantém os erros livres de dados internos', async t => {
  const { send } = await fixture(t)
  const path = '/auth/login'
  assert.equal((await send(path, 'POST', {}, '', { 'Content-Type': 'text/plain' })).status, 400)
  assert.equal((await send(path, 'POST', [])).status, 400)
  assert.equal((await send(path, 'POST', { password: 'x'.repeat(17000) })).status, 413)
  const blocked = await send('/users/me', 'PATCH', { firstName: 'Teste' }, '', { Origin: 'null' })
  assert.equal(blocked.status, 403)
})

test('a limitação por IP cobre emails diferentes e o registo', async t => {
  const { send } = await fixture(t)
  for (let i = 0; i < 30; i++) {
    const invalid = await send('/auth/login', 'POST', { email: i + '@example.invalid' })
    assert.equal(invalid.status, 400)
  }
  assert.equal((await send('/auth/register', 'POST', registration())).status, 429)
})

test('a sessão deixa de autorizar uma conta que já não existe', async t => {
  const { db, send } = await fixture(t)
  const fields = registration()
  await send('/auth/register', 'POST', fields)
  const { cookie, json } = await send('/auth/login', 'POST', fields)
  db.prepare('DELETE FROM users WHERE id = ?').run(json.user.id)
  assert.equal((await send('/auth/me', 'GET', {}, cookie)).status, 401)
})

// Preencher a memória sem repetir a derivação de palavras-passe mil vezes.
function fillSessions(sessions, count) {
  const req = { get: () => undefined }
  const res = { cookie() {} }
  for (let i = 0; i < count; i++) {
    assert.equal(sessions.start(req, res, i + 1), true)
  }
}

test('capacidade máxima, recusa controlada, rotação e libertação por logout', async t => {
  const { send, sessions } = await fixture(t)
  const fields = registration()
  await send('/auth/register', 'POST', fields)
  const login = cookie => send('/auth/login', 'POST', fields, cookie)
  const first = await login()
  assert.equal(first.status, 200)
  fillSessions(sessions, MAX_SESSIONS - 1)
  assert.equal(sessions.size, MAX_SESSIONS)

  const blocked = await login()
  assert.equal(blocked.status, 503)
  assert.equal(blocked.headers.get('retry-after'), '60')
  assert.equal(blocked.cookie, '')
  assert.equal(sessions.size, MAX_SESSIONS)
  assert.equal((await send('/auth/me', 'GET', {}, first.cookie)).status, 200)

  const rotated = await login(first.cookie)
  assert.equal(rotated.status, 200)
  assert.equal(sessions.size, MAX_SESSIONS)
  assert.equal((await send('/auth/me', 'GET', {}, first.cookie)).status, 401)
  const ended = await send('/auth/logout', 'POST', {}, rotated.cookie)
  assert.match(ended.headers.get('set-cookie'), /Expires=Thu, 01 Jan 1970/)
  assert.equal(sessions.size, MAX_SESSIONS - 1)
  assert.equal((await login()).status, 200)
  assert.equal(sessions.size, MAX_SESSIONS)
})

test('a capacidade é recuperada na expiração mesmo antes da limpeza periódica', t => {
  let time = 0
  const sessions = sessionStore({ secret: randomBytes(32), now: () => time })
  t.after(() => sessions.close())
  fillSessions(sessions, 1)
  time += 1
  fillSessions(sessions, MAX_SESSIONS - 1)
  time = 3600000
  fillSessions(sessions, 1)
  assert.equal(sessions.size, MAX_SESSIONS)
})

test('o temporizador remove apenas as sessões expiradas sem novos logins', t => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  let time = 0
  const sessions = sessionStore({ secret: randomBytes(32), now: () => time })
  t.after(() => sessions.close())
  fillSessions(sessions, 1)
  time = 60000
  fillSessions(sessions, 1)
  time = 3600000
  t.mock.timers.tick(60000)
  assert.equal(sessions.size, 1)
  time += 60000
  t.mock.timers.tick(60000)
  assert.equal(sessions.size, 0)
})

test('o encerramento limpa a memória e cancela o temporizador', t => {
  const clear = t.mock.method(globalThis, 'clearInterval')
  const sessions = sessionStore({ secret: randomBytes(32) })
  fillSessions(sessions, 2)
  sessions.close()
  assert.equal(sessions.size, 0)
  assert.equal(clear.mock.callCount(), 1)
})

test('perfis académicos e autorização reservada ao vendedor', async t => {
  const { db, send } = await fixture(t, true)
  const accounts = await createDemoAccounts(db)
  assert.equal(accounts.length, 4)
  assert.equal(new Set(accounts.map(account => account.password)).size, 4)
  const users = db.prepare('SELECT email, role FROM users ORDER BY id').all()
  assert.deepEqual(users.map(row => row.role), ['buyer', 'buyer', 'seller', 'seller'])
  assert.ok(users.every(row => row.email.endsWith('@example.invalid')))
  const before = db.serialize()
  await assert.rejects(createDemoAccounts(db))
  assert.ok(before.equals(db.serialize()))

  const result = await send('/auth/login', 'POST', accounts[2])
  assert.equal(result.status, 200)
  assert.equal(result.json.user.role, 'seller')
  assert.match(result.headers.get('set-cookie'), /^__Host-.*; Secure;/)

  // Exercitar o middleware sem criar uma rota comercial.
  const sellerOnly = requireRole('seller')
  function status(user) {
    let code
    const response = { status(value) { code = value; return this }, json() {} }
    sellerOnly({ user }, response, () => { code = 200 })
    return code
  }
  assert.equal(status(null), 401)
  assert.equal(status(users[0]), 403)
  assert.equal(status(result.json.user), 200)
})
