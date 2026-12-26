import { NavLink } from 'react-router'
import { useAuth } from '../context/AuthContext'

export default function Navigation() {
  const { user, loading, logout, ending } = useAuth()
  return (
    <nav aria-label="Principal">
      <NavLink to="/">Início</NavLink>
      {loading ? <span role="status">A verificar sessão…</span> : user ? (
        <>
          <NavLink to="/perfil">Perfil</NavLink>
          {user.role === 'seller' && <span className="seller-mark">Vendedor</span>}
          <button type="button" disabled={ending} onClick={logout}>
            {ending ? 'A terminar…' : 'Terminar sessão'}
          </button>
        </>
      ) : (
        <>
          <NavLink to="/entrar">Entrar</NavLink>
          <NavLink className="signup" to="/criar-conta">Criar conta</NavLink>
        </>
      )}
    </nav>
  )
}
