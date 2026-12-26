// Posições na ilustração local, da esquerda para a direita e de cima para baixo.
// Uma referência da base nunca é utilizada como URL.
const tiles = ['t-shirt-preta', 'bone-bordo', 'playmat', 'gorro-verde', 'pin', 'patch', 't-shirt-cru', 'bone-preto', 'gorro-bordo']

export default function ProductVisual({ product, eager = false }) {
  if (/^[0-9a-f]{32}\.webp$/.test(product.imagePath)) {
    const source = product.isActive === false
      ? '/api/seller/products/' + product.id + '/image'
      : '/api/product-images/' + product.imagePath
    return <img className="article-picture uploaded" src={source}
      alt={'Imagem de ' + product.name} loading={eager ? 'eager' : 'lazy'} />
  }
  const tile = tiles.indexOf(product.imagePath)
  if (tile < 0) {
    return (
      <div className="article-picture placeholder" role="img" aria-label="Imagem de substituição">
        <span>Imagem de substituição</span>
      </div>
    )
  }
  const position = (tile % 3) * 50 + '% ' + Math.floor(tile / 3) * 50 + '%'
  return <div className="article-picture" role="img" aria-label={'Ilustração de ' + product.name}
    style={{ backgroundPosition: position }} />
}
