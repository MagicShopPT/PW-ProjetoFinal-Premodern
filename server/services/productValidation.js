// Só referências para ilustrações locais. Nenhum URL é interpretado pelo servidor.
export const images = new Map([
  ['t-shirt-preta', 'T-shirt preta'],
  ['bone-bordo', 'Boné bordô'],
  ['playmat', 'Playmat'],
  ['gorro-verde', 'Gorro verde'],
  ['pin', 'Pin'],
  ['patch', 'Patch'],
  ['t-shirt-cru', 'T-shirt cru'],
  ['bone-preto', 'Boné preto'],
  ['gorro-bordo', 'Gorro bordô'],
])

export class ProductError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

export function positiveId(value) {
  if (typeof value !== 'string' || !/^[1-9]\d{0,15}$/.test(value) || !Number.isSafeInteger(Number(value))) {
    throw new ProductError('Identificador inválido.')
  }
  return Number(value)
}

function integer(value, min, max, label) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new ProductError(label + ' deve ser um inteiro entre ' + min + ' e ' + max + '.')
  }
  return value
}

// Converter os dois grupos separadamente evita multiplicar uma fração binária.
export function toCents(value) {
  const match = typeof value === 'string' && /^(\d{1,7})(?:[,.](\d{1,2}))?$/.exec(value.trim())
  if (!match) throw new ProductError('Indique um preço em euros com até duas casas decimais.')
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'))
}

function textField(value, max, label) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max || value.includes('\0')) {
    throw new ProductError(label + ': indique entre 1 e ' + max + ' caracteres.')
  }
  return value.trim()
}

export function productFields(body, editing = false) {
  const required = ['name', 'description', 'price', 'stock', 'categoryId']
  const allowed = [...required, 'imagePath']
  if (editing) allowed.push('isActive')
  const keys = Object.keys(body)
  if (keys.some(key => !allowed.includes(key))) throw new ProductError('Campo não autorizado.')
  if (!keys.length || (!editing && required.some(key => !Object.hasOwn(body, key)))) {
    throw new ProductError('Preencha os campos obrigatórios do produto.')
  }

  const fields = {}
  if (Object.hasOwn(body, 'name')) fields.name = textField(body.name, 120, 'Nome')
  if (Object.hasOwn(body, 'description')) fields.description = textField(body.description, 3000, 'Descrição')
  if (Object.hasOwn(body, 'price')) fields.priceCents = toCents(body.price)
  if (Object.hasOwn(body, 'stock')) fields.stock = integer(body.stock, 0, 1000000, 'Stock')
  if (Object.hasOwn(body, 'categoryId')) {
    fields.categoryId = integer(body.categoryId, 1, Number.MAX_SAFE_INTEGER, 'Categoria')
  }
  if (Object.hasOwn(body, 'imagePath')) {
    if (body.imagePath !== null && !images.has(body.imagePath)) {
      throw new ProductError('Escolha uma imagem da lista ou deixe a imagem por definir.')
    }
    fields.imagePath = body.imagePath
  }
  if (Object.hasOwn(body, 'isActive')) {
    if (typeof body.isActive !== 'boolean') throw new ProductError('Estado inválido.')
    fields.isActive = body.isActive
  }
  return fields
}

export function productQuery(query) {
  const allowed = ['search', 'category', 'sort', 'page', 'limit']
  if (Object.keys(query).some(key => !allowed.includes(key) || typeof query[key] !== 'string')) {
    throw new ProductError('Parâmetros de consulta inválidos.')
  }
  const { search = '', category, sort = 'recent', page = '1', limit = '6' } = query
  if (search.length > 100 || search.includes('\0')) throw new ProductError('Pesquise até 100 caracteres.')
  return {
    search: search.trim(),
    category: category === undefined ? null : positiveId(category),
    sort,
    page: integer(positiveId(page), 1, 100000, 'Página'),
    limit: integer(positiveId(limit), 1, 48, 'Limite'),
  }
}
