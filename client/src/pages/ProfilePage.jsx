import { useEffect, useState } from 'react'
import AccountForm from '../components/AccountForm'
import { useAuth } from '../context/AuthContext'
import { accounts } from '../services/accounts'

export default function ProfilePage() {
  const { user, setUser } = useAuth()
  const [profile, setProfile] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    accounts.profile().then(data => {
      if (active) setProfile(data)
    }).catch(error => {
      if (!active) return
      if (error.status === 401) setUser(null)
      else setError(error.message)
    })
    return () => { active = false }
  }, [setUser])

  async function update(fields) {
    try {
      const updated = await accounts.update(fields)
      setProfile(updated)
      setUser(updated)
    } catch (error) {
      if (error.status === 401) setUser(null)
      throw error
    }
  }

  if (error) return <p className="wrap" role="alert">{error}</p>
  if (!profile) return <p className="wrap" role="status">A carregar o perfil…</p>
  return <AccountForm mode="profile" key={user.id} user={profile} title="Perfil"
    action="Guardar alterações" onSubmit={update} />
}
