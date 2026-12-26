import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'
import { useApiStatus } from '../hooks/useApiStatus'

const messages = {
  loading: 'A verificar a ligação…',
  online: 'Ligação estabelecida',
  offline: 'API indisponível. Recarregue a página para tentar novamente.',
}

export default function ApiStatus() {
  const status = useApiStatus()
  const { hash } = useLocation()
  const section = useRef(null)

  useEffect(() => {
    if (hash === '#estado') section.current.focus()
  }, [hash])

  return (
    <section className="wrap health" id="estado" tabIndex={-1} ref={section} aria-labelledby="api-title">
      <svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <rect x="3" y="4" width="26" height="10" rx="2" />
        <rect x="3" y="18" width="26" height="10" rx="2" />
        <path d="M8 9h3M8 23h3M22 9h2M22 23h2" />
      </svg>
      <div>
        <h2 id="api-title">Estado da API</h2>
        <code>GET /api/health</code>
      </div>
      <p role="status" className={status}>{messages[status]}</p>
    </section>
  )
}
