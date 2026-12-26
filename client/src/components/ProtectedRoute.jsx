import { Navigate, Outlet } from 'react-router'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute({ role }) {
  const { user, loading, warning } = useAuth()
  if (loading) return <p role="status" className="wrap">A verificar a sessão…</p>
  if (!user && warning) return null
  if (user && role && user.role !== role) {
    return <p className="wrap shop-message" role="alert">
      {role === 'buyer' ? 'Área reservada a compradores.' : 'Área reservada a vendedores.'}
    </p>
  }
  return user ? <Outlet /> : <Navigate to="/entrar" replace />
}
