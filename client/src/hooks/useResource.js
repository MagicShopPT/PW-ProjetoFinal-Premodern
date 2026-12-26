import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'

// O caminho identifica o pedido. Uma resposta antiga não deve substituir filtros mais recentes.
export function useResource(load, key = '') {
  const { setUser } = useAuth()
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)

  useEffect(() => {
    let current = true
    load(key).then(data => {
      if (current) setResult({ load, key, revision, data })
    }).catch(error => {
      if (!current) return
      if (error.status === 401) setUser(null)
      setResult({ load, key, revision, error })
    })
    return () => { current = false }
  }, [load, key, revision, setUser])

  const retry = () => setRevision(value => value + 1)
  if (result?.load !== load || result.key !== key || result.revision !== revision) {
    return { loading: true, retry }
  }
  return { ...result, retry }
}
