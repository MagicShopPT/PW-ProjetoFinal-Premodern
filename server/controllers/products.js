import { removeUnused, uploadDirectory } from '../services/productImages.js'
import { listCategories } from '../repositories/categoriesRepository.js'
import { pageOfProducts, publicProduct } from '../repositories/productsRepository.js'
import { images, positiveId, productQuery, ProductError } from '../services/productValidation.js'
import { createProduct, editProduct, deleteProduct, sellerProduct, presentProduct } from '../services/products.js'

export function productController(db, uploadDir = uploadDirectory) {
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
    const id = positiveId(req.params.id)
    const previous = sellerProduct(db, id, req.user.id).imagePath
    const row = editProduct(db, id, req.user.id, req.body)
    if (previous !== row.imagePath) removeUnused(db, uploadDir, previous)
    res.json({ product: presentProduct(row) })
  }

  function remove(req, res) {
    const id = positiveId(req.params.id)
    const previous = sellerProduct(db, id, req.user.id).imagePath
    const action = deleteProduct(db, id, req.user.id)
    if (action === 'deleted') removeUnused(db, uploadDir, previous)
    res.json({ action })
  }

  function categories(req, res) {
    res.json({ categories: listCategories(db), images: Object.fromEntries(images) })
  }

  return { list, detail, create, edit, remove, categories }
}
