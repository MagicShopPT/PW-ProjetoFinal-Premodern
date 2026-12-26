import { ProductError } from './productValidation.js'
import { publicProduct } from '../repositories/productsRepository.js'
import * as reviews from '../repositories/reviewsRepository.js'
import * as favorites from '../repositories/favoritesRepository.js'
import { presentProduct } from './products.js'

function active(db, id) {
  if (!publicProduct(db, id)) throw new ProductError('Produto não encontrado.', 404)
}

export function publicReviews(db, id) {
  active(db, id)
  const list = reviews.publishedReviews(db, id)
  const count = list.length
  const sum = list.reduce((total, entry) => total + entry.rating, 0)
  return { reviews: list, count, average: count ? sum / count : null }
}

export function myReview(db, id, buyerId) {
  active(db, id)
  return reviews.personalReview(db, id, buyerId)
}

export function writeReview(db, id, buyerId, body) {
  const { rating, comment = '' } = body
  if (Object.keys(body).some(k => !['rating', 'comment'].includes(k)) ||
      !Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new ProductError('Indique uma classificação inteira entre 1 e 5 estrelas.')
  }
  if (typeof comment !== 'string' || comment.length > 600 || !comment.isWellFormed() ||
      /[<>\u0000-\u0008\u000b-\u001f]/u.test(comment)) {
    throw new ProductError('Use texto simples até 600 caracteres, sem marcação HTML.')
  }
  return db.transaction(() => {
    const { eligible } = myReview(db, id, buyerId)
    if (!eligible) throw new ProductError('É necessária uma compra não cancelada deste produto.', 403)
    reviews.saveReview(db, id, buyerId, rating, comment.trim())
    return reviews.personalReview(db, id, buyerId)
  }).immediate()
}

export function deleteReview(db, id, buyerId) {
  // Mesmo após cancelamento, o autor pode retirar o seu comentário.
  if (!reviews.removeReview(db, id, buyerId)) throw new ProductError('Avaliação não encontrada.', 404)
}

export function myFavorites(db, buyerId) {
  return favorites.favoriteProducts(db, buyerId).map(row =>
    row.name === null ? { id: row.id, unavailable: true } : presentProduct(row))
}

export function setFavorite(db, id, buyerId, adding) {
  db.transaction(() => {
    if (adding) {
      active(db, id)
      favorites.keepFavorite(db, buyerId, id)
    } else favorites.removeFavorite(db, buyerId, id)
  }).immediate()
}
