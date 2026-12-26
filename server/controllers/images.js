import { positiveId, ProductError } from '../services/productValidation.js'
import { encodeImage, readImage, saveImage, uploadDirectory } from '../services/productImages.js'
import { sellerProduct, presentProduct } from '../services/products.js'

export function imageController({ db, uploadDir = uploadDirectory, sessions }) {
  async function save(req, res) {
    const id = req.params.id === undefined ? null : positiveId(req.params.id)
    const sellerId = req.user.id
    if (id) sellerProduct(db, id, sellerId)
    const { fields, file } = req.body
    if (Object.keys(req.body).length !== 2 || !fields || typeof fields !== 'object' ||
        Array.isArray(fields) || Object.hasOwn(fields, 'imagePath')) {
      throw new ProductError('Indique os dados do artigo e uma única imagem.')
    }
    res.locals.decoding = true
    let bytes
    try {
      bytes = await encodeImage(file)
    } finally {
      res.locals.release()
    }
    if (res.destroyed) return
    // A sessão pode expirar ou ser revogada durante a descodificação.
    sessions.requireUser(req, res, () => {
      if (req.user.id !== sellerId || req.user.role !== 'seller') throw new ProductError('Acesso reservado.', 403)
      const row = saveImage(db, uploadDir, id, sellerId, fields, bytes)
      res.status(id ? 200 : 201).json({ product: presentProduct(row) })
    })
  }

  function show(req, res) {
    const owned = req.params.id !== undefined
    const name = owned ? sellerProduct(db, positiveId(req.params.id), req.user.id).imagePath : req.params.name
    const bytes = readImage(db, uploadDir, name, owned)
    if (!bytes) throw new ProductError('Imagem não encontrada.', 404)
    res.set({ 'Content-Type': 'image/webp', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' })
    res.send(bytes)
  }
  return { save, show }
}
