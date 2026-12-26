import { Link } from 'react-router'
import ApiStatus from '../components/ApiStatus'

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="wrap">
          <p className="label">Loja online</p>
          <h1>Premodern <em>Portugal</em></h1>
          <p className="intro">A loja de merchandising da comunidade Premodern Portugal é um projeto académico em desenvolvimento.</p>
          <Link className="shop-button hero-link" to="/produtos">Explorar o catálogo <span aria-hidden="true">→</span></Link>
        </div>
      </section>
      <ApiStatus />
    </>
  )
}
