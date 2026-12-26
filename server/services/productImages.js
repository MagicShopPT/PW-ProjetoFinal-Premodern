import { randomBytes } from 'node:crypto'
import { mkdirSync, openSync, closeSync, writeFileSync, unlinkSync, lstatSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'
import { ProductError } from './productValidation.js'
import { createProduct, editProduct, sellerProduct } from './products.js'
import { imageUse } from '../repositories/productsRepository.js'
import { isUpload } from './imageReference.js'

export const uploadDirectory = fileURLToPath(new URL('../uploads/', import.meta.url))
const maxBytes = 5000000
const maxPixels = 12000000
const types = { jpg: 'jpeg', jpeg: 'jpeg', png: 'png', webp: 'webp' }

// O descodificador PNG pode tratar o primeiro quadro de um APNG como imagem estática.
// Percorrer apenas os cabeçalhos dos blocos, sem interpretar ou descomprimir os píxeis.
function staticPng(bytes) {
  let offset = 8
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset)
    const type = bytes.toString('latin1', offset + 4, offset + 8)
    if (type === 'acTL' || type === 'fcTL' || type === 'fdAT') return false
    offset += length + 12
    if (type === 'IEND') return length === 0 && offset === bytes.length
  }
  return false
}

function decodeBase64(file, invalid) {
  const content = file.content
  // Libertar a referência no objeto do pedido antes de iniciar o trabalho assíncrono.
  delete file.content
  const length = content.length
  if (length > Math.ceil(maxBytes / 3) * 4) throw new ProductError('Imagem acima de 5 MB.', 413)
  if (length % 4 || /[^A-Za-z0-9+/=]/u.test(content)) throw invalid()
  const padding = content.endsWith('==') ? 2 : content.endsWith('=') ? 1 : 0
  if (content.includes('=') && content.indexOf('=') !== length - padding) throw invalid()
  if (length / 4 * 3 - padding > maxBytes) throw new ProductError('Imagem acima de 5 MB.', 413)

  const bytes = Buffer.from(content, 'base64')
  if (bytes.length > maxBytes) throw new ProductError('Imagem acima de 5 MB.', 413)
  // Basta comparar o grupo final: só aí podem existir bits de enchimento não canónicos.
  if (bytes.subarray(-(3 - padding)).toString('base64') !== content.slice(-4)) throw invalid()
  return bytes
}

export async function encodeImage(file) {
  const invalid = () => new ProductError('Escolha uma imagem JPEG, PNG ou WebP válida, com extensão simples e formato correspondente.')
  if (!file || typeof file !== 'object' || Object.keys(file).length !== 3 ||
      typeof file.name !== 'string' || typeof file.content !== 'string') throw invalid()
  const match = /^[\p{L}\p{M}0-9 _()-]{1,120}\.(jpe?g|png|webp)$/iu.exec(file.name)
  const type = match && types[match[1].toLowerCase()]
  if (!type || file.type !== 'image/' + type || !file.content.length) throw invalid()
  const buffer = decodeBase64(file, invalid)

  // Evitar passar documentos ou formatos vetoriais ao descodificador.
  const signature = {
    jpeg: buffer.subarray(0, 3).toString('hex') === 'ffd8ff' && buffer.subarray(-2).toString('hex') === 'ffd9',
    png: buffer.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
      buffer.subarray(-12).toString('hex') === '0000000049454e44ae426082',
    webp: buffer.toString('latin1', 0, 4) === 'RIFF' && buffer.toString('latin1', 8, 12) === 'WEBP' &&
      buffer.readUInt32LE(4) + 8 === buffer.length,
  }
  if (!signature[type] || (type === 'png' && !staticPng(buffer))) throw invalid()
  try {
    const input = sharp(buffer, { limitInputPixels: maxPixels, failOn: 'warning' })
    const { format, width, height, pages } = await input.metadata()
    if (format !== type || !width || !height || width > 4096 || height > 4096 ||
        width * height > maxPixels || pages > 1) throw invalid()
    return await input.autoOrient().resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 84 }).toBuffer()
  } catch {
    throw new ProductError('Imagem inválida. Use uma imagem estática até 4096 px por lado e 12 megapíxeis.')
  }
}

export function removeUnused(db, directory, reference) {
  if (!isUpload(reference)) return
  try {
    if (!lstatSync(directory).isDirectory() || imageUse(db, reference).referencesCount) return
    const path = join(directory, reference)
    if (lstatSync(path).isFile()) unlinkSync(path)
  } catch (error) {
    // O commit já terminou. Uma falha de limpeza não deve ser apresentada como falha de gravação.
    if (error.code !== 'ENOENT') console.warn('Limpeza de imagem pendente.')
  }
}

export function saveImage(db, directory, id, sellerId, fields, bytes) {
  const reference = randomBytes(16).toString('hex') + '.webp'
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  if (!lstatSync(directory).isDirectory()) throw new ProductError('Armazenamento indisponível.', 503)
  const path = join(directory, reference)
  let written = false
  let previous
  try {
    const row = db.transaction(() => {
      if (id) previous = sellerProduct(db, id, sellerId).imagePath
      // wx recusa qualquer colisão. O produto mantém a referência anterior até ao commit.
      const fd = openSync(path, 'wx', 0o600)
      written = true
      try {
        writeFileSync(fd, bytes)
      } finally {
        closeSync(fd)
      }
      return id ? editProduct(db, id, sellerId, fields, reference) : createProduct(db, sellerId, fields, reference)
    }).immediate()
    removeUnused(db, directory, previous)
    return row
  } catch (error) {
    if (written) removeUnused(db, directory, reference)
    throw error
  }
}

export function readImage(db, directory, name, owned = false) {
  if (!isUpload(name) || (!owned && !imageUse(db, name).published)) return null
  const path = join(directory, name)
  try {
    if (!lstatSync(directory).isDirectory() || !lstatSync(path).isFile()) return null
    const bytes = readFileSync(path)
    if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return bytes
  } catch {
    return null
  }
  return null
}
