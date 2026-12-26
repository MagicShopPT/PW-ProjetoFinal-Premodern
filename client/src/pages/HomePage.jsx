import ApiStatus from '../components/ApiStatus'

export default function HomePage() {
  return (
    <>
      <section className="hero">
        <div className="wrap">
          <p className="label">Loja online</p>
          <h1>Premodern <em>Portugal</em></h1>
          <p className="intro">A loja de merchandising da comunidade Premodern Portugal é um projeto académico em desenvolvimento.</p>
        </div>
      </section>
      <ApiStatus />
    </>
  )
}
