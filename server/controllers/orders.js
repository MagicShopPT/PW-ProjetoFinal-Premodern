import { orderHistory, visibleLines } from '../repositories/ordersRepository.js'
import { changeCart, checkout, readCart, OrderError } from '../services/orders.js'
import { positiveId } from '../services/productValidation.js'

export function orderController(db) {
  function cart(req, res) {
    res.json(readCart(db, req.session))
  }

  function change(req, res) {
    const id = req.params.id === undefined ? null : positiveId(req.params.id)
    res.json(changeCart(db, req.session, id, req.method, req.body))
  }

  function confirm(req, res) {
    const { order, replay } = checkout(db, req.session, req.body)
    res.status(replay ? 200 : 201).json({ order })
  }

  function list(req, res) {
    res.json({ orders: orderHistory(db, req.user) })
  }

  function detail(req, res) {
    const id = positiveId(req.params.id)
    const [order] = orderHistory(db, req.user, id)
    if (!order) throw new OrderError('Encomenda não encontrada.', 404)
    res.json({ order: { ...order, items: visibleLines(db, req.user, id) } })
  }

  return { cart, change, confirm, list, detail }
}
