import { isUpload } from './imageReference.js'
import * as products from '../repositories/productsRepository.js'
import { productFields, ProductError, images } from './productValidation.js'

function checkCategory(db, id) {
  if (id !== undefined && !db.prepare('SELECT 1 FROM categories WHERE id = ?').get(id)) {
    throw new ProductError('Categoria inexistente.')
  }
}

export function sellerProduct(db, id, sellerId) {
  const product = products.ownedProduct(db, id, sellerId)
  if (!product) throw new ProductError('Produto não encontrado.', 404)
  return product
}

export function createProduct(db, sellerId, body, upload) {
  const fields = productFields(body)
  if (upload) fields.imagePath = upload
  checkCategory(db, fields.categoryId)
  const id = products.insertProduct(db, { ...fields, sellerId })
  return sellerProduct(db, id, sellerId)
}

export function editProduct(db, id, sellerId, body, upload) {
  return db.transaction(() => {
    const current = sellerProduct(db, id, sellerId)
    const changes = upload && !Object.keys(body).length ? {} : productFields(body, true)
    if (upload) changes.imagePath = upload
    checkCategory(db, changes.categoryId)
    products.updateProduct(db, id, sellerId, { ...current, ...changes })
    return sellerProduct(db, id, sellerId)
  }).immediate()
}

export function deleteProduct(db, id, sellerId) {
  // A reserva de escrita impede uma nova referência entre a consulta e a eliminação.
  return db.transaction(() => {
    const current = sellerProduct(db, id, sellerId)
    if (current.hasHistory) {
      products.updateProduct(db, id, sellerId, { ...current, isActive: false })
      return 'deactivated'
    }
    if (!products.removeProduct(db, id, sellerId)) {
      throw new ProductError('Não foi possível eliminar o produto.', 409)
    }
    return 'deleted'
  }).immediate()
}

export function presentProduct(row) {
  const product = {
    ...row,
    imagePath: images.has(row.imagePath) || isUpload(row.imagePath) ? row.imagePath : null,
    available: row.stock > 0 && row.isActive !== 0,
  }
  if ('isActive' in row) product.isActive = Boolean(row.isActive)
  if ('hasHistory' in row) product.hasHistory = Boolean(row.hasHistory)
  return product
}
