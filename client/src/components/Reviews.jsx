import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../context/AuthContext'
import { useResource } from '../hooks/useResource'
import { community } from '../services/community'
import { RequestError } from './ProductInfo'

function Stars({ rating }) {
  return <span className="stars" role="img" aria-label={rating + ' de 5 estrelas'}>
    {'★'.repeat(rating) + '☆'.repeat(5 - rating)}
  </span>
}

function PersonalReview({ id, reload }) {
  const { data, loading, error, retry } = useResource(community.mine, id)
  const { setUser } = useAuth()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const [message, setMessage] = useState('')
  async function save(fields) {
    if (!fields && !window.confirm('Eliminar a sua avaliação?')) return
    setBusy(true)
    setProblem('')
    setMessage('')
    try {
      if (fields) await community.save(id, fields)
      else await community.remove(id)
      setMessage(fields ? 'Avaliação guardada.' : 'Avaliação eliminada.')
      retry()
      reload()
    } catch (err) {
      if (err.status === 401) setUser(null)
      setProblem(err.message)
    } finally {
      setBusy(false)
    }
  }
  const own = data?.review
  return (
    <div>
      {loading && <p role="status">A consultar a sua avaliação…</p>}
      {error && <RequestError error={error} retry={retry} />}
      {problem && <p role="alert">{problem}</p>}
      <p role="status">{message}</p>
      {data && !data.eligible && <p>Para avaliar, precisa de uma compra não cancelada deste artigo.</p>}
      {data?.eligible && (
        <ReviewForm own={own} save={save} busy={busy} />
      )}
      {own && <button className="plain-btn" disabled={busy} onClick={() => save(null)}>Eliminar a minha avaliação</button>}
    </div>
  )
}

export default function Reviews({ id }) {
  const { user } = useAuth()
  const { data, loading, error, retry } = useResource(community.reviews, id)
  return (
    <section className="reviews" aria-labelledby="review-title">
      <h2 id="review-title">Avaliações</h2>
      {loading && <p role="status">A carregar avaliações…</p>}
      {error && <RequestError error={error} retry={retry} />}
      {data && (data.count ? (
        <>
          <p><strong>Média de {data.average.toLocaleString('pt-PT', { maximumFractionDigits: 2 })} em 5</strong>
            {' · '}{data.count} {data.count === 1 ? 'avaliação' : 'avaliações'}</p>
          <ul>
            {data.reviews.map((review, index) => (
              <li key={index}>
                <Stars rating={review.rating} /> · {review.author} · {review.createdAt.slice(0, 10).split('-').reverse().join('/')}
                {review.comment && <p>{review.comment}</p>}
              </li>
            ))}
          </ul>
        </>
      ) : <p>Ainda não há avaliações.</p>)}
      {!user && <Link to="/entrar">Iniciar sessão como comprador para avaliar</Link>}
      {user?.role === 'buyer' && <PersonalReview id={id} reload={retry} />}
    </section>
  )
}

function ReviewForm({ own, save, busy }) {
  const [rating, setRating] = useState(own?.rating ?? null)
  const [comment, setComment] = useState(own?.comment ?? '')
  function submit(event) {
    event.preventDefault()
    save({ rating, comment })
  }
  return (
    <form className="review-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <legend>{own ? 'Editar a minha avaliação' : 'Avaliar este produto'}</legend>
        <div className="rating-input">
          {[1, 2, 3, 4, 5].map(n => (
            <label key={n}>
              <input type="radio" name="rating" value={n} required checked={rating === n}
                onChange={() => setRating(n)}
                aria-label={n + (n === 1 ? ' estrela' : ' estrelas')} />
              <span aria-hidden="true">{n} ★</span>
            </label>
          ))}
        </div>
        <label>Comentário opcional (até 600 caracteres)
          <textarea name="comment" rows={3} maxLength={600} value={comment}
            onChange={event => setComment(event.target.value)} />
        </label>
        <button type="submit" className="shop-button">{busy ? 'A guardar…' : 'Guardar avaliação'}</button>
      </fieldset>
    </form>
  )
}
