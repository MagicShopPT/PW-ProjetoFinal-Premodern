import { Link, useLocation } from 'react-router'

export default function Navigation() {
  const { pathname, hash } = useLocation()
  return (
    <nav aria-label="Principal">
      <Link to="/" aria-current={pathname === '/' && !hash ? 'page' : undefined}>Início</Link>
      <Link to="/#estado" aria-current={hash === '#estado' ? 'location' : undefined}>
        Estado da API
      </Link>
    </nav>
  )
}
