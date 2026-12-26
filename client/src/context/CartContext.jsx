import { createContext, useContext, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from './AuthContext'
import { request } from '../services/http'
import { accounts } from '../services/accounts'

const CartContext = createContext(null)

export function useCart() {
  return useContext(CartContext)
}

export function CartProvider({ children }) {
  const { user, loading } = useAuth()
  // Uma troca de sessão noutro separador também deve descartar o estado privado deste.
  useEffect(() => {
    if (loading) return
    let current = true
    async function checkAccount() {
      try {
        const active = await accounts.session()
        if (current && active.id !== user?.id) window.location.replace('/')
      } catch (problem) {
        if (current && problem.status === 401 && user) window.location.replace('/')
      }
    }
    function restore(event) {
      if (event.persisted) checkAccount()
    }
    window.addEventListener('focus', checkAccount)
    window.addEventListener('pageshow', restore)
    return () => {
      current = false
      window.removeEventListener('focus', checkAccount)
      window.removeEventListener('pageshow', restore)
    }
  }, [loading, user])
  return <SessionCart key={user?.id ?? 'guest'} buyer={user?.role === 'buyer'}>{children}</SessionCart>
}

function SessionCart({ buyer, children }) {
  const { setUser } = useAuth()
  const [cart, setCart] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [revision, setRevision] = useState(0)
  const refresh = () => {
    setCart(null)
    setRevision(n => n + 1)
  }

  useEffect(() => {
    if (!buyer) return
    let current = true
    request('/cart').then(result => {
      if (current) setCart(result)
    }).catch(problem => {
      if (!current) return
      if (problem.status === 401) setUser(null)
      setError(problem.message)
    })
    return () => { current = false }
  }, [buyer, revision, setUser])

  async function write(path, method, fields = {}) {
    if (busy || !cart) return
    setError('')
    setBusy(true)
    try {
      const result = await request(path, method, { ...fields, version: cart.version })
      if (result.order) refresh()
      else setCart(result)
      return result
    } catch (problem) {
      if (problem.status === 401) setUser(null)
      setError(problem.message)
      if (problem.status === 409 || problem.status === 404) refresh()
    } finally {
      setBusy(false)
    }
  }

  const value = {
    cart, busy, error, refresh: () => { setError(''); refresh() },
    update: (id, quantity) => write('/cart/' + id, 'PUT', { quantity }),
    remove: id => write(id ? '/cart/' + id : '/cart', 'DELETE'),
    confirm: shippingAddress => write('/orders', 'POST', { shippingAddress }),
  }
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

export function AddProduct({ product }) {
  const { user } = useAuth()
  const { cart, busy, update, error, refresh } = useCart()
  const [notice, setNotice] = useState(null)
  if (user?.role !== 'buyer' || !product.available) return null
  const quantity = cart?.items.find(i => i.productId === product.id)?.quantity ?? 0
  async function add() {
    setNotice(Boolean(await update(product.id, quantity + 1)))
  }
  return (
    <div className="add-article">
      <button className="shop-button" disabled={busy || !cart || quantity >= Math.min(product.stock, 99)}
        aria-label={'Adicionar ao carrinho: ' + product.name} onClick={add}>
        {quantity >= Math.min(product.stock, 99) ? 'Limite atingido' : 'Adicionar ao carrinho'}
      </button>
      {notice && quantity > 0 && <p role="status"><Link to="/carrinho">Ver carrinho · {quantity} deste artigo</Link></p>}
      {error && (notice === false || !cart) && <p role="alert">{error} <button className="plain-btn" onClick={refresh}>Atualizar</button></p>}
    </div>
  )
}
