import { request } from './http'

export const catalog = {
  options: () => request('/categories'),
  list: (query, seller) => request((seller ? '/seller/products?' : '/products?') + query),
  detail: (id, seller = false) => request((seller ? '/seller/products/' : '/products/') + encodeURIComponent(id)),
  create: body => request('/products', 'POST', body),
  edit: (id, body) => request('/products/' + encodeURIComponent(id), 'PATCH', body),
  remove: id => request('/products/' + encodeURIComponent(id), 'DELETE'),
}

export async function uploadProduct(id, fields, file) {
  const content = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result.split(',')[1])
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'))
    reader.readAsDataURL(file)
  })
  const path = id ? '/seller/products/' + id + '/image' : '/seller/products/with-image'
  return request(path, id ? 'PUT' : 'POST', { fields, file: { name: file.name, type: file.type, content } })
}
