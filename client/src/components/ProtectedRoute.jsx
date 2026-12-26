import { Navigate, Outlet } from 'react-router'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute() {
  const { user, loading, warning } = useAuth()
  if (loading) return <p role="status" className="wrap">A verificar a sessão…</p>
  if (!user && warning) return null
  return user ? <Outlet /> : <Navigate to="/entrar" replace />
}
