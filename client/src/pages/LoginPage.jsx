import { Navigate, useLocation, useNavigate } from 'react-router'
import AccountForm from '../components/AccountForm'
import { useAuth } from '../context/AuthContext'
import { accounts } from '../services/accounts'

export default function LoginPage() {
  const { user, setUser, loading } = useAuth()
  const navigate = useNavigate()
  const { state } = useLocation()
  if (loading) return <p role="status">A verificar a sessão…</p>
  if (user) return <Navigate to="/perfil" replace />

  async function login(fields) {
    setUser(await accounts.login(fields))
    navigate('/perfil', { replace: true })
  }

  return <AccountForm mode="login" title="Entrar" action="Entrar" onSubmit={login}
    notice={state?.registered ? 'Conta criada. Inicie sessão para continuar.' : ''} />
}
