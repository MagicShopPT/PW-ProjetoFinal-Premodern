import { request } from './http'

export const history = {
  list: path => request(path),
  detail: path => request(path),
}

const labels = {
  pending: 'Pendente', processing: 'Em preparação', shipped: 'Enviada',
  delivered: 'Entregue', cancelled: 'Cancelada',
}

export function orderLabel(order) {
  const date = new Date(order.createdAt.replace(' ', 'T') + 'Z')
  return date.toLocaleString('pt-PT') + ' · ' + labels[order.status]
}
