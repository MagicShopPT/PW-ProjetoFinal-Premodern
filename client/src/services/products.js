import { request } from './http'

export const catalog = {
  options: () => request('/categories'),
  list: (query, seller) => request((seller ? '/seller/products?' : '/products?') + query),
  detail: (id, seller = false) => request((seller ? '/seller/products/' : '/products/') + encodeURIComponent(id)),
  create: body => request('/products', 'POST', body),
  edit: (id, body) => request('/products/' + encodeURIComponent(id), 'PATCH', body),
  remove: id => request('/products/' + encodeURIComponent(id), 'DELETE'),
}
