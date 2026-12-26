import { useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router'
import Header from './Header'
import Footer from './Footer'
import { useAuth } from '../context/AuthContext'

export default function Layout() {
  const { warning, refresh } = useAuth()
  const { pathname, hash } = useLocation()
  const previousPath = useRef(pathname)
  const main = useRef(null)

  useEffect(() => {
    if (previousPath.current !== pathname && !hash) main.current.focus()
    previousPath.current = pathname
  }, [pathname, hash])

  return (
    <>
      <a className="skip" href="#conteudo">Saltar para o conteúdo</a>
      <Header />
      <main id="conteudo" tabIndex={-1} ref={main}>
        {warning && (
          <div className="session-warning" role="alert">
            {warning} <button type="button" onClick={refresh}>Verificar sessão</button>
          </div>
        )}
        <Outlet />
      </main>
      <Footer />
    </>
  )
}
