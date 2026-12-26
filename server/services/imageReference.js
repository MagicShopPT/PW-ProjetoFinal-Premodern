// O formato é interno. Os formulários não podem fornecer uma referência gravada.
export function isUpload(value) {
  return typeof value === 'string' && /^[a-f0-9]{32}\.webp$/.test(value)
}
