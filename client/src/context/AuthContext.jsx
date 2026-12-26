import { createContext, useContext, useEffect, useState } from 'react'
import { accounts } from '../services/accounts'

const AuthContext = createContext(null)

export function useAuth() {
  return useContext(AuthContext)
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [warning, setWarning] = useState('')
  const [ending, setEnding] = useState(false)

  async function refresh() {
    setLoading(true)
    setWarning('')
    try {
      setUser(await accounts.session())
    } catch (error) {
      setUser(null)
      if (error.status !== 401) setWarning('Não foi possível verificar a sessão.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { refresh() }, [])

  async function logout() {
    setEnding(true)
    try {
      await accounts.logout()
      // Descartar também os dados do formulário e o estado React da conta.
      window.location.replace('/')
    } catch {
      setWarning('Não foi possível confirmar o fim da sessão.')
      setEnding(false)
    }
  }

  return (
    <AuthContext.Provider value={{ user, setUser, loading, warning, refresh, logout, ending }}>
      {children}
    </AuthContext.Provider>
  )
}
