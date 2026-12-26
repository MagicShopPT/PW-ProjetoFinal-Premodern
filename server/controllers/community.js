import { positiveId, ProductError } from '../services/productValidation.js'
import * as community from '../services/community.js'

function productId(req) {
  if (Object.keys(req.query).length || (req.method === 'DELETE' && Object.keys(req.body).length)) {
    throw new ProductError('Pedido com parâmetros inesperados.')
  }
  return positiveId(req.params.id)
}

export function communityController(db) {
  return {
    list(req, res) {
      res.json(community.publicReviews(db, productId(req)))
    },
    mine(req, res) {
      res.json(community.myReview(db, productId(req), req.user.id))
    },
    save(req, res) {
      res.json(community.writeReview(db, productId(req), req.user.id, req.body))
    },
    remove(req, res) {
      community.deleteReview(db, productId(req), req.user.id)
      res.json({ review: null })
    },
    favorites(req, res) {
      if (Object.keys(req.query).length) throw new ProductError('Pedido sem parâmetros de consulta.')
      res.json({ products: community.myFavorites(db, req.user.id) })
    },
    favorite(req, res) {
      if (Object.keys(req.body).length) throw new ProductError('Envie um objeto vazio.')
      const favorite = req.method === 'PUT'
      community.setFavorite(db, productId(req), req.user.id, favorite)
      res.json({ favorite })
    },
  }
}
