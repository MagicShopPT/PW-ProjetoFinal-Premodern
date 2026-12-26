import { Link } from 'react-router'
import Navigation from './Navigation'

export default function Header() {
  return (
    <header>
      <div className="wrap">
        <Link className="brand" to="/">
          <svg width="40" height="44" viewBox="0 0 40 44" aria-hidden="true">
            <path fill="currentColor" fillRule="evenodd" d="M2 3h7v6h6V3h10v6h6V3h7v19Q38 34 20 42Q2 34 2 22ZM11 15v11l9 8 9-8V15h-5v9h-8v-9Z"/>
          </svg>
          Premodern Portugal
        </Link>
        <Navigation />
      </div>
    </header>
  )
}
