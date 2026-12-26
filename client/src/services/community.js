import { request } from './http'

export const community = {
  favorites: () => request('/favorites'),
  favorite: (id, added) => request('/favorites/' + id, added ? 'PUT' : 'DELETE'),
  reviews: id => request('/products/' + id + '/reviews'),
  mine: id => request('/products/' + id + '/reviews/me'),
  save: (id, body) => request('/products/' + id + '/reviews/me', 'PUT', body),
  remove: id => request('/products/' + id + '/reviews/me', 'DELETE'),
}
