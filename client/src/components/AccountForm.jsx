import { useFields } from '../hooks/useFields'
import { useState } from 'react'
import { Link } from 'react-router'
import './account.css'

export default function AccountForm({ mode, title, action, onSubmit, user, notice }) {
  const login = mode === 'login'
  const profile = mode === 'profile'
  const { values, field } = useFields({
    ...(!login && { firstName: user?.first_name ?? '', lastName: user?.last_name ?? '' }),
    ...(!profile && { email: '', password: '' }),
  })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setSaved(false)
    try {
      await onSubmit(values)
      if (profile) setSaved(true)
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="account">
      <div className="wrap">
        <div className="account-panel">
          <p className="label">{profile ? 'A minha conta' : 'Premodern Portugal'}</p>
          <h1>{title}</h1>
          {profile && (
            <p className="identity">{user.email} · {user.role === 'seller' ? 'Vendedor' : 'Comprador'}</p>
          )}
          <p className="required-note">Todos os campos são obrigatórios.</p>
          <form method="post" onSubmit={submit} aria-busy={busy} onChange={() => {
            setSaved(false)
            setError('')
          }}>
            <fieldset disabled={busy}>
              {!login && (
                <div className="name-pair">
                  <label>Nome próprio
                    <input {...field('firstName')} autoComplete="given-name" maxLength={60}
                      required />
                  </label>
                  <label>Apelido
                    <input {...field('lastName')} autoComplete="family-name" maxLength={60}
                      required />
                  </label>
                </div>
              )}
              {!profile && (
                <>
                  <label>Email
                    <input {...field('email')} type="email" autoComplete="username" required maxLength={254} />
                  </label>
                  <label>Palavra-passe
                    <input {...field('password')} type="password" required maxLength={128}
                      minLength={login ? undefined : 12}
                      aria-describedby={login ? undefined : 'regra'}
                      autoComplete={login ? 'current-password' : 'new-password'} />
                    {!login && <small id="regra">Use entre 12 e 128 caracteres.</small>}
                  </label>
                </>
              )}
              {error && <p role="alert">{error}</p>}
              <button type="submit">{busy ? 'A processar…' : action}</button>
            </fieldset>
          </form>
          <p role="status">{saved ? 'Alterações guardadas.' : notice}</p>
          {login && <p>Ainda não tem conta? <Link to="/criar-conta">Criar conta</Link></p>}
          {mode === 'register' && <p>Já tem conta? <Link to="/entrar">Entrar</Link></p>}
        </div>
      </div>
    </section>
  )
}
