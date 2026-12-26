import { listCategories } from '../repositories/categoriesRepository.js'
import { pageOfProducts, publicProduct } from '../repositories/productsRepository.js'
import { images, positiveId, productQuery, ProductError } from '../services/productValidation.js'
import { createProduct, editProduct, deleteProduct, sellerProduct, presentProduct } from '../services/products.js'

export function productController(db) {
  function list(req, res) {
    const result = pageOfProducts(db, productQuery(req.query), req.user?.id)
    res.json({ ...result, products: result.products.map(presentProduct) })
  }

  function detail(req, res) {
    const id = positiveId(req.params.id)
    const row = req.user ? sellerProduct(db, id, req.user.id) : publicProduct(db, id)
    if (!row) throw new ProductError('Produto não encontrado.', 404)
    res.json({ product: presentProduct(row) })
  }

  function create(req, res) {
    const row = createProduct(db, req.user.id, req.body)
    res.status(201).json({ product: presentProduct(row) })
  }

  function edit(req, res) {
    const row = editProduct(db, positiveId(req.params.id), req.user.id, req.body)
    res.json({ product: presentProduct(row) })
  }

  function remove(req, res) {
    const action = deleteProduct(db, positiveId(req.params.id), req.user.id)
    res.json({ action })
  }

  function categories(req, res) {
    res.json({ categories: listCategories(db), images: Object.fromEntries(images) })
  }

  return { list, detail, create, edit, remove, categories }
}
