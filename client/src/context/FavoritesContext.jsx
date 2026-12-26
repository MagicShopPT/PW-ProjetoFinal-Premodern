import { createContext, useContext, useState } from 'react'
import { useResource } from '../hooks/useResource'
import { useAuth } from './AuthContext'
import { community } from '../services/community'

const Favorites = createContext(null)

export function useFavorites() {
  return useContext(Favorites)
}

export function FavoritesProvider({ children }) {
  const { user } = useAuth()
  if (user?.role !== 'buyer') return children
  return <BuyerFavorites key={user.id}>{children}</BuyerFavorites>
}

function BuyerFavorites({ children }) {
  const { data, loading, error, retry } = useResource(community.favorites)
  const { setUser } = useAuth()
  const [busy, setBusy] = useState(null)
  const [message, setMessage] = useState('')
  async function toggle(id, added) {
    setBusy(id)
    setMessage('')
    try {
      await community.favorite(id, !added)
      retry()
    } catch (problem) {
      if (problem.status === 401) setUser(null)
      setMessage(problem.message)
    } finally {
      setBusy(null)
    }
  }
  return <Favorites.Provider value={{ data, loading, error, retry, busy, toggle, message }}>{children}</Favorites.Provider>
}

export function FavoriteButton({ product }) {
  const state = useFavorites()
  if (!state) return null
  const { data, loading, busy, toggle, error, retry, message } = state
  const selected = Boolean(data?.products.some(row => row.id === product.id))
  const label = selected ? 'Remover dos favoritos' : 'Adicionar aos favoritos'
  return (
    <div className="favorite-action">
      <button className="plain-btn heart" type="button" aria-pressed={selected}
        aria-label={label + ': ' + (product.name || 'Artigo indisponível')}
        disabled={loading || Boolean(error) || busy !== null} onClick={() => toggle(product.id, selected)}>
        <span aria-hidden="true">{selected ? '♥' : '♡'}</span> {selected ? 'Nos favoritos' : 'Favoritos'}
      </button>
      {error && <button className="plain-btn" onClick={retry}>Recarregar favoritos</button>}
      {message && <p role="alert">{message}</p>}
    </div>
  )
}
