import { openAccountDatabase } from './accounts.js'
import { insertCategory } from '../repositories/categoriesRepository.js'
import { insertProduct } from '../repositories/productsRepository.js'

// Dados fictícios para a demonstração académica, sem credenciais.
const examples = [
  ['T-shirts', 't-shirts', 'T-shirt Castelo', 1990, 12, 't-shirt-preta', 'Algodão preto com uma gravura do castelo ao pôr do sol.'],
  ['Bonés', 'bones', 'Boné Torre', 1450, 6, 'bone-bordo', 'Boné bordô com torre bordada e presilha ajustável.'],
  ['Playmats', 'playmats', 'Playmat Fortaleza', 2590, 7, 'playmat', 'Tapete de jogo com paisagem ribeirinha e base antiderrapante.'],
  ['Gorros', 'gorros', 'Gorro Inverno', 1200, 0, 'gorro-verde', 'Malha verde com dobra larga e castelo bordado.'],
  ['Pins', 'pins', 'Pin Baluarte', 450, 15, 'pin', 'Emblema esmaltado em forma de escudo com acabamento dourado.'],
  ['Patches', 'patches', 'Patch Alvorada', 550, 20, 'patch', 'Emblema circular bordado para coser num casaco ou mochila.'],
  ['T-shirts', 't-shirts', 'T-shirt Marfim', 1990, 10, 't-shirt-cru', 'Algodão cru com impressão em tons de terracota.'],
  ['Bonés', 'bones', 'Boné Brasão', 1450, 2, 'bone-preto', 'Boné preto com rebordo curvo e brasão dourado.'],
  ['Gorros', 'gorros', 'Gorro Escudo', 1300, 8, 'gorro-bordo', 'Gorro bordô de malha canelada com emblema.'],
]

export function seedCatalog(db) {
  return db.transaction(() => {
    const sellers = db.prepare(`
      SELECT id FROM users WHERE role = 'seller' AND email IN (?, ?) ORDER BY email
    `).pluck().all('vendedor1@example.invalid', 'vendedor2@example.invalid')
    if (sellers.length !== 2) throw new Error('Prepare as contas académicas primeiro.')
    if (db.prepare('SELECT 1 FROM products').get() || db.prepare('SELECT 1 FROM categories').get()) {
      return 'O catálogo já tem dados. Registos preservados.'
    }
    const categories = new Map()
    examples.forEach(([category, slug, name, priceCents, stock, imagePath, description], index) => {
      if (!categories.has(slug)) categories.set(slug, insertCategory(db, category, slug))
      insertProduct(db, {
        name, description, sellerId: sellers[index % 2], categoryId: categories.get(slug),
        priceCents, stock, imagePath,
      })
    })
    return 'Catálogo académico preparado.'
  }).immediate()
}

if (import.meta.main) {
  if (process.env.ACADEMIC_DEMO !== '1' || process.env.NODE_ENV === 'production') {
    throw new Error('Use apenas a base académica local com ACADEMIC_DEMO=1.')
  }
  const db = openAccountDatabase()
  try {
    console.info(seedCatalog(db))
  } finally {
    db.close()
  }
}
