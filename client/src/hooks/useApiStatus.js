import { useEffect, useState } from 'react'
import { checkHealth } from '../services/api'

export function useApiStatus() {
  const [status, setStatus] = useState('loading')

  useEffect(() => {
    const controller = new AbortController()
    const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(5000)])

    async function verify() {
      try {
        const online = await checkHealth(signal)
        if (!controller.signal.aborted) setStatus(online ? 'online' : 'offline')
      } catch {
        if (!controller.signal.aborted) setStatus('offline')
      }
    }

    verify()
    return () => controller.abort()
  }, [])

  return status
}
