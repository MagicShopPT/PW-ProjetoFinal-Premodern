import { useFields } from '../hooks/useFields'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useAuth } from '../context/AuthContext'
import { catalog, uploadProduct } from '../services/products'
import { useResource } from '../hooks/useResource'
import { RequestError } from '../components/ProductInfo'
import ProductVisual from '../components/ProductVisual'

async function formData(id) {
  const [options, detail] = await Promise.all([catalog.options(), id && catalog.detail(id, true)])
  return { ...options, product: detail?.product }
}

export default function ProductFormPage() {
  const { id } = useParams()
  const { data, loading, error, retry } = useResource(formData, id || '')
  return (
    <section className="wrap shop">
      <Link to="/vendedor/produtos" className="return-link">← Os meus produtos</Link>
      <h1>{id ? 'Editar produto' : 'Criar produto'}</h1>
      {loading && <p role="status">A preparar o formulário…</p>}
      {error && <RequestError error={error} retry={retry} />}
      {data && (data.categories.length
        ? <ProductForm key={id || 'novo'} {...data} />
        : <p role="status">Ainda não há categorias disponíveis. Contacte o responsável pela loja.</p>)}
    </section>
  )
}

function ProductForm({ categories, images, product }) {
  const navigate = useNavigate()
  const { setUser } = useAuth()
  const { values, field } = useFields({
    name: product?.name ?? '', description: product?.description ?? '',
    categoryId: product?.categoryId ?? '', stock: product?.stock ?? '',
    price: product ? (product.priceCents / 100).toFixed(2).replace('.', ',') : '',
  })
  const [imagePath, setImagePath] = useState(product?.imagePath || '')
  const [preview, setPreview] = useState('')
  const [current, setCurrent] = useState(null)
  const keep = product?.imagePath && !Object.hasOwn(images, product.imagePath)

  function choose(event) {
    const file = event.target.files[0]
    setCurrent(file ?? null)
    setPreview('')
    setError(null)
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5000000) {
      setError(new Error('Escolha JPEG, PNG ou WebP até 5 MB.'))
      setCurrent(null)
      event.target.value = ''
      return
    }
    const reader = new FileReader()
    const input = event.target
    reader.onload = () => { if (input.files[0] === file) setPreview(reader.result) }
    reader.readAsDataURL(file)
  }

  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)

  async function save(event) {
    event.preventDefault()
    const fields = {
      name: values.name,
      description: values.description,
      categoryId: Number(values.categoryId),
      stock: Number(values.stock),
      price: values.price,
      ...(current || (keep && imagePath === product.imagePath) ? {} : { imagePath: imagePath || null }),
    }
    setBusy(true)
    setError(null)
    try {
      if (current) await uploadProduct(product?.id, fields, current)
      else if (product) await catalog.edit(product.id, fields)
      else await catalog.create(fields)
      const message = product ? 'Produto atualizado.' : 'Produto publicado no catálogo.'
      navigate('/vendedor/produtos', { replace: true, state: { message } })
    } catch (error) {
      if (error.status === 401) setUser(null)
      setError(error)
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="product-form" onSubmit={save} aria-busy={busy}>
      <fieldset disabled={busy}>
        <legend>Todos os campos são obrigatórios, exceto a imagem.</legend>
        <label>Nome do produto
          <input {...field('name')} required maxLength={120} />
        </label>
        <label>Descrição
          <textarea {...field('description')} rows={5} required maxLength={3000} />
        </label>
        <label>Categoria
          <select {...field('categoryId')} required>
            <option value="">Escolher categoria</option>
            {categories.map(option => <option value={option.id} key={option.id}>{option.name}</option>)}
          </select>
        </label>
        <div className="product-numbers">
          <label>Preço (€)
            <input {...field('price')} inputMode="decimal" required placeholder="19,90" maxLength={10}
              pattern="[0-9]{1,7}([.,][0-9]{1,2})?" title="Exemplo: 19,90" />
          </label>
          <label>Stock
            <input {...field('stock')} type="number" min={0} step={1} max={1000000} required />
          </label>
        </div>
        <label>Imagem (opcional)
          <select disabled={Boolean(current)} value={imagePath} onChange={event => setImagePath(event.target.value)}>
            {keep && <option value={product.imagePath}>Manter imagem atual</option>}
            <option value="">Imagem de substituição</option>
            {Object.entries(images).map(([key, name]) => <option value={key} key={key}>{name}</option>)}
          </select>
        </label>
        <label>Ou carregar uma imagem
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={choose} aria-describedby="upload-rules" />
        </label>
        <p id="upload-rules">JPEG, PNG ou WebP estático até 5 MB, 4096 px por lado e 12 megapíxeis. Use apenas imagens autorizadas.</p>
        {current && <button className="plain-btn" type="button" onClick={event => {
          event.currentTarget.form.querySelector('input[type=file]').value = ''
          setCurrent(null)
          setPreview('')
        }}>Retirar seleção e voltar às imagens locais</button>}
        {busy && <p role="status">A processar o artigo e a imagem…</p>}
        {error && <RequestError error={error} />}
        <div className="seller-actions">
          <button type="submit" className="shop-button">{busy ? 'A guardar…' : 'Guardar produto'}</button>
          <Link to="/vendedor/produtos">Cancelar</Link>
        </div>
      </fieldset>
      <aside>
        <h2>Pré-visualização</h2>
        {preview ? <img className="article-picture uploaded" src={preview} alt="Pré-visualização do ficheiro selecionado" />
          : <ProductVisual eager product={{ id: product?.id, isActive: product?.isActive, name: images[imagePath] || product?.name, imagePath }} />}
        {product && <p>{product.isActive ? 'Produto ativo.' : 'Este produto continuará inativo após a edição.'}</p>}
      </aside>
    </form>
  )
}
