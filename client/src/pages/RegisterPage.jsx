import { Navigate, useNavigate } from 'react-router'
import AccountForm from '../components/AccountForm'
import { useAuth } from '../context/AuthContext'
import { accounts } from '../services/accounts'

export default function RegisterPage() {
  const navigate = useNavigate()
  const { user, loading } = useAuth()
  if (loading) return <p role="status">A verificar a sessão…</p>
  if (user) return <Navigate to="/perfil" replace />

  async function register(fields) {
    await accounts.register(fields)
    navigate('/entrar', { replace: true, state: { registered: true } })
  }

  return <AccountForm mode="register" title="Criar conta" action="Criar conta" onSubmit={register} />
}
