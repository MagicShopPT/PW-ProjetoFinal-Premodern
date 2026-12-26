import { Link } from 'react-router'

export default function NotFoundPage() {
  return (
    <section className="hero">
      <div className="wrap">
        <p className="label">Erro 404</p>
        <h1>Página <em>não encontrada</em></h1>
        <Link className="back" to="/">Voltar ao início</Link>
      </div>
    </section>
  )
}
