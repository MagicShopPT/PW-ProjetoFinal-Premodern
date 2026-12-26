import { useState } from 'react'
import { history, labels } from '../services/orders'

export default function OrderStatus({ path, data, retry, onSuccess }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function change(status) {
    const warning = status === 'cancelled' ? ' O stock será reposto.' : ''
    if (!window.confirm('Confirmar a mudança para «' + labels[status] + '»?' + warning)) return
    setBusy(true)
    setError('')
    try {
      await history.update(path, status)
      onSuccess('Estado atualizado para «' + labels[status] + '».')
      retry()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="sale-status">
      <h2>Estado · {labels[data.order.status]}</h2>
      {data.mixed ? <p>Esta encomenda inclui vários vendedores. O estado global é apenas de consulta.</p>
        : data.transitions.length ? data.transitions.map(status => (
          <button key={status} className="shop-button" disabled={busy} onClick={() => change(status)}>
            {status === 'cancelled' ? 'Cancelar e repor stock' : 'Marcar como ' + labels[status].toLowerCase()}
          </button>
        )) : <p>Estado final. Não são possíveis mais alterações.</p>}
      {error && <p role="alert">{error} <button className="plain-btn" onClick={retry}>Atualizar</button></p>}
    </div>
  )
}
