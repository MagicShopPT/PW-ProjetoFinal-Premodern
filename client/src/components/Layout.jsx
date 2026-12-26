import { useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router'
import Header from './Header'
import Footer from './Footer'

export default function Layout() {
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
        <Outlet />
      </main>
      <Footer />
    </>
  )
}
