import { request } from './http'

export const history = {
  update: (path, status) => request(path + '/status', 'PATCH', { status }),
  list: path => request(path),
  detail: path => request(path),
}

export const labels = {
  pending: 'Pendente', processing: 'Em preparação', shipped: 'Enviada',
  delivered: 'Entregue', cancelled: 'Cancelada',
}

export function orderLabel(order) {
  const date = new Date(order.createdAt.replace(' ', 'T') + 'Z')
  return date.toLocaleString('pt-PT') + ' · ' + labels[order.status]
}
