import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { openDatabase } from '../db/connection.js'
import { initialize } from '../db/init.js'
import { seed } from '../db/seed.js'
import { findByEmail, insertBuyer } from '../repositories/usersRepository.js'
import { insertCategory, listCategories } from '../repositories/categoriesRepository.js'
import { byCategory, bySeller } from '../repositories/productsRepository.js'
import { ordersForSeller, itemsForOrder } from '../repositories/ordersRepository.js'
import { insertReview, reviewsForProduct } from '../repositories/reviewsRepository.js'
import { insertFavorite, favoritesForBuyer } from '../repositories/favoritesRepository.js'

function temporaryDatabase(t) {
  const dir = mkdtempSync(join(tmpdir(), 'premodern-test-'))
  const db = openDatabase(join(dir, 'test.sqlite'))
  t.after(() => {
    if (db.open) db.close()
    rmSync(dir, { recursive: true, force: true })
  })
  return db
}

function database(t) {
  const db = temporaryDatabase(t)
  initialize(db)
  return db
}

function assertUnchanged(db, failure = /desconhecido/) {
  const before = readFileSync(db.name)
  assert.throws(() => initialize(db), failure)
  assert.equal(db.inTransaction, false)
  assert.ok(readFileSync(db.name).equals(before), 'O ficheiro rejeitado foi alterado')
}

test('uma base nova recebe a identificação PWMP e reabre sem escritas', (t) => {
  const db = database(t)
  assert.equal(db.pragma('application_id', { simple: true }), 0x50574D50)
  assert.equal(db.pragma('user_version', { simple: true }), 2)
  insertCategory(db, 'Local', 'local')
  const before = readFileSync(db.name)
  db.close()
  const reopened = openDatabase(db.name)
  try {
    initialize(reopened)
    assert.ok(readFileSync(reopened.name).equals(before))
    assert.equal(listCategories(reopened)[0].slug, 'local')
  } finally {
    reopened.close()
  }
})

test('rejeição sem alterar um único byte do ficheiro temporário', async (t) => {
  const cases = [
    ['base alheia com versão 1', 'CREATE TABLE alheia (id INTEGER); PRAGMA user_version = 1'],
    ['identificador alheio sem tabelas', 'PRAGMA application_id = 123'],
    ['versão 1 sem estrutura', 'PRAGMA user_version = 1'],
    ['versão desconhecida', 'PRAGMA user_version = 77'],
    ['identificação copiada com estrutura parcial',
      'PRAGMA application_id = 0x50574D50; PRAGMA user_version = 2; CREATE TABLE users (id INTEGER)'],
  ]
  for (const [name, sql] of cases) {
    await t.test(name, (t) => {
      const db = temporaryDatabase(t)
      db.exec(sql)
      assertUnchanged(db)
    })
  }
})

test('uma identificação correta não autoriza reparar estruturas adulteradas', async (t) => {
  const cases = [
    ['tabela alterada', 'ALTER TABLE users ADD COLUMN extra TEXT'],
    ['vista adicional', 'CREATE VIEW extra AS SELECT id FROM orders'],
    ['índice ausente', 'DROP INDEX items_order'],
    ['trigger ausente', 'DROP TRIGGER prevent_item_delete'],
    ['trigger homónimo ineficaz', `
      DROP TRIGGER fixed_item;
      CREATE TRIGGER fixed_item BEFORE UPDATE ON order_items BEGIN SELECT 1; END;
    `],
    ['perfil de outra aplicação', 'PRAGMA application_id = 42'],
    ['versão sem identificação', 'PRAGMA application_id = 0'],
    ['versão antiga incompleta', `
      DROP TRIGGER prevent_item_delete;
      DROP INDEX items_order;
      PRAGMA application_id = 0;
      PRAGMA user_version = 1;
    `],
  ]
  for (const [name, sql] of cases) {
    await t.test(name, (t) => {
      const db = database(t)
      db.exec(sql)
      assertUnchanged(db)
    })
  }
})

test('a verificação de integridade rejeita dados que violam CHECK', (t) => {
  const db = database(t)
  db.exec(`
    PRAGMA ignore_check_constraints = ON;
    INSERT INTO categories (name, slug) VALUES ('Teste', 'inválido!');
    PRAGMA ignore_check_constraints = OFF;
  `)
  assert.notEqual(db.pragma('integrity_check', { simple: true }), 'ok')
  assertUnchanged(db, /integridade/)
})

test('a base antiga com uma referência órfã não recebe identificação', (t) => {
  const db = database(t)
  db.exec(`
    DROP TRIGGER prevent_item_delete;
    PRAGMA application_id = 0;
    PRAGMA user_version = 1;
    PRAGMA foreign_keys = OFF;
    INSERT INTO favorites (user_id, product_id) VALUES (10, 20);
    PRAGMA foreign_keys = ON;
  `)
  // Faltam as duas referências do favorito: utilizador e produto.
  assert.equal(db.pragma('foreign_key_check').length, 2)
  assertUnchanged(db, /integridade/)
})

test('versão 1 sem identificação conserva os dados e permite reverter a identificação', (t) => {
  const db = temporaryDatabase(t)
  // Reproduzir a versão 1 sem tocar na base de desenvolvimento.
  const sql = readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8')
  const previous = sql.replace(/CREATE TRIGGER IF NOT EXISTS prevent_item_delete[^]*?END;/, '')
  assert.notEqual(previous, sql)
  db.exec(previous)
  db.pragma('user_version = 1')
  // Dados sintéticos com a mesma estrutura da versão 1.
  db.exec(`
    INSERT INTO users (first_name, last_name, email, password_hash, role)
    VALUES ('Loja', 'Exemplo', 'loja@example.invalid', hex(randomblob(64)), 'seller'),
           ('Cliente', 'Exemplo', 'cliente@example.invalid', hex(randomblob(64)), 'buyer');
    INSERT INTO categories (name, slug) VALUES ('Local', 'local');
    INSERT INTO products (seller_id, category_id, name, description, price_cents, stock)
    VALUES (1, 1, 'Pin', 'Exemplo', 200, 1);
    INSERT INTO orders (buyer_id, shipping_address, total_cents) VALUES (2, 'Fictícia', 400);
    INSERT INTO order_items (order_id, product_id, seller_id, product_name, quantity, unit_price_cents)
    VALUES (1, 1, 1, 'Pin', 2, 200);
    INSERT INTO reviews (user_id, product_id, rating) VALUES (2, 1, 5);
    INSERT INTO favorites (user_id, product_id) VALUES (2, 1);
  `)
  const rows = () => [
    db.prepare('SELECT * FROM users ORDER BY id').all(),
    listCategories(db), bySeller(db, 1), db.prepare('SELECT * FROM orders').all(),
    itemsForOrder(db, 1), reviewsForProduct(db, 1), favoritesForBuyer(db, 2),
  ]
  const original = rows()
  const before = db.serialize()

  const attempt = db.transaction(() => {
    initialize(db)
    assert.equal(db.pragma('user_version', { simple: true }), 2)
    assert.equal(db.pragma('application_id', { simple: true }), 0x50574D50)
    throw new Error('Interromper transação externa')
  })
  assert.throws(attempt, /Interromper transação externa/)
  assert.deepEqual(db.serialize(), before)

  initialize(db)
  assert.deepEqual(rows(), original)
  assert.throws(() => db.prepare('DELETE FROM order_items').run(), { code: 'SQLITE_CONSTRAINT_TRIGGER' })
  assert.equal(db.pragma('application_id', { simple: true }), 0x50574D50)
  assert.equal(db.pragma('user_version', { simple: true }), 2)
  assert.equal(db.pragma('integrity_check', { simple: true }), 'ok')
  assert.deepEqual(db.pragma('foreign_key_check'), [])
  assert.ok(db.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'prevent_item_delete'").get())
})

test('criação das sete tabelas e inicialização repetida preservam os dados', (t) => {
  const db = database(t)
  assert.equal(db.pragma('foreign_keys', { simple: true }), 1)
  assert.deepEqual(db.prepare("SELECT name FROM sqlite_schema WHERE type = 'table' ORDER BY name").pluck().all(),
    ['categories', 'favorites', 'order_items', 'orders', 'products', 'reviews', 'users'])
  insertCategory(db, 'Pins', 'pins')
  initialize(db)
  assert.equal(listCategories(db).length, 1)
  assert.deepEqual(db.pragma('foreign_key_check'), [])
})

test('inicialização recusa um esquema alheio sem o modificar', (t) => {
  const db = temporaryDatabase(t)
  db.exec('CREATE TABLE original (id INTEGER PRIMARY KEY)')
  assert.throws(() => initialize(db), /desconhecido/)
  assert.deepEqual(db.pragma('table_list').filter(row => row.name === 'users'), [])
})

test('NOT NULL, UNIQUE e parâmetros tratam conteúdo SQL como texto', (t) => {
  const db = database(t)
  const name = "D'ouro'); DROP TABLE categories; --"
  insertCategory(db, name, 'ouro')
  assert.throws(() => insertCategory(db, null, 'teste'), { code: 'SQLITE_CONSTRAINT_NOTNULL' })
  assert.throws(() => insertCategory(db, 'Outro', 'ouro'), { code: 'SQLITE_CONSTRAINT_UNIQUE' })
  assert.equal(listCategories(db)[0].name, name)
  assert.equal(findByEmail(db, "' OR 1=1 --"), undefined)
})

test('uma violação de integridade reverte todas as escritas em várias tabelas', (t) => {
  const db = database(t)
  const write = db.transaction(() => {
    insertCategory(db, 'Pins', 'pins')
    db.prepare('INSERT INTO favorites (user_id, product_id) VALUES (?, ?)').run(80, 90)
  })
  assert.throws(write, { code: 'SQLITE_CONSTRAINT_FOREIGNKEY' })
  assert.deepEqual(listCategories(db), [])
  assert.equal(db.inTransaction, false)
})

test('o seed preserva dados locais previamente inseridos', (t) => {
  const db = database(t)
  insertCategory(db, 'Local', 'local')
  seed(db)
  assert.deepEqual(listCategories(db).map(row => row.slug), ['local'])
  assert.equal(db.prepare('SELECT count(*) FROM users').pluck().get(), 0)
})

test('demonstração isolada', async (t) => {
  const db = database(t)
  seed(db)
  const buyer = findByEmail(db, 'A@example.invalid')
  const seller = findByEmail(db, 'norte@example.invalid')
  const other = findByEmail(db, 'sul@example.invalid')
  const category = listCategories(db).find(row => row.slug === 't-shirts')
  const [shirt] = byCategory(db, category.id)
  const [order] = ordersForSeller(db, seller.id)

  await t.test('cada vendedor identifica a mesma encomenda com artigos de ambos', () => {
    const mixed = db.transaction(() => {
      const [product] = bySeller(db, other.id)
      db.prepare(`
        INSERT INTO order_items (order_id, product_id, seller_id, product_name, quantity, unit_price_cents)
        SELECT ?, id, seller_id, name, 1, price_cents FROM products WHERE id = ?
      `).run(order.id, product.id)
      assert.equal(ordersForSeller(db, other.id).filter(row => row.id === order.id).length, 1)
      assert.equal(ordersForSeller(db, seller.id).filter(row => row.id === order.id).length, 1)
      assert.equal(new Set(itemsForOrder(db, order.id).map(item => item.seller_id)).size, 2)
      throw new Error('Reverter cenário de teste')
    })
    assert.throws(mixed, /Reverter cenário de teste/)
    assert.equal(itemsForOrder(db, order.id).length, 2)
  })

  await t.test('seed repetido conserva as sete tabelas e os hashes', () => {
    const snapshot = () => db.serialize()
    const before = snapshot()
    seed(db)
    assert.deepEqual(snapshot(), before)
    assert.deepEqual(db.pragma('foreign_key_check'), [])
    assert.equal(db.pragma('integrity_check', { simple: true }), 'ok')
    assert.equal(db.prepare("SELECT count(*) FROM users WHERE password_hash LIKE 'scrypt$%'").pluck().get(), 4)
    assert.equal('password_hash' in buyer, false)
  })

  await t.test('a criação pública ignora role e impede a promoção por UPDATE', () => {
    const id = insertBuyer(db, {
      firstName: 'Conta', lastName: 'Teste', role: 'seller',
      email: 'teste@example.invalid', passwordHash: db.prepare('SELECT password_hash FROM users LIMIT 1').pluck().get(),
    })
    assert.equal(findByEmail(db, 'teste@example.invalid').role, 'buyer')
    assert.throws(() => db.prepare("UPDATE users SET role = 'seller' WHERE id = ?").run(id),
      { code: 'SQLITE_CONSTRAINT_TRIGGER' })
  })

  await t.test('produtos por categoria e vendedor, incluindo artigos esgotados', () => {
    assert.equal(shirt.seller_id, seller.id)
    assert.equal(shirt.category_id, category.id)
    assert.equal(byCategory(db, category.id).length, 1)
    const products = bySeller(db, seller.id)
    assert.equal(products.length, 3)
    assert.ok(products.every(p => p.seller_id === seller.id))
    assert.ok(products.some(p => p.stock === 0))
    assert.deepEqual(bySeller(db, '1 OR 1=1'), [])
  })

  await t.test('preço, stock, estado e quantidade inválidos', () => {
    const invalid = { code: 'SQLITE_CONSTRAINT_CHECK' }
    assert.throws(() => db.prepare('UPDATE products SET price_cents = -1').run(), invalid)
    assert.throws(() => db.prepare('UPDATE products SET stock = -1').run(), invalid)
    assert.throws(() => db.prepare('UPDATE products SET price_cents = 1.75').run(),
      { code: 'SQLITE_CONSTRAINT_DATATYPE' })
    assert.throws(() => db.prepare("UPDATE orders SET status = 'unknown'").run(), invalid)
    assert.throws(() => db.prepare(`
      INSERT INTO order_items (order_id, product_id, seller_id, product_name, quantity, unit_price_cents)
      SELECT ?, id, seller_id, name, 0, price_cents FROM products WHERE id = ?
    `).run(order.id, shirt.id), invalid)
  })

  await t.test('avaliações de 1 a 5 e uma por comprador e produto', () => {
    for (const rating of [0, 6]) {
      assert.throws(() => insertReview(db, buyer.id, shirt.id, rating, ''), { code: 'SQLITE_CONSTRAINT_CHECK' })
    }
    assert.throws(() => insertReview(db, buyer.id, shirt.id, 3, ''), { code: 'SQLITE_CONSTRAINT_UNIQUE' })
    assert.equal(reviewsForProduct(db, shirt.id)[0].rating, 5)
    assert.throws(() => insertReview(db, seller.id, shirt.id, 4, ''), { code: 'SQLITE_CONSTRAINT_TRIGGER' })
  })

  await t.test('favoritos sem duplicações', () => {
    const [id] = favoritesForBuyer(db, buyer.id)
    assert.ok(id)
    assert.throws(() => insertFavorite(db, buyer.id, id), { code: 'SQLITE_CONSTRAINT_PRIMARYKEY' })
  })

  await t.test('as linhas aceitam inserção transacional e rejeitam edição, eliminação e substituição', () => {
    const before = db.serialize()
    const create = db.transaction(() => {
      const id = db.prepare(`
        INSERT INTO orders (buyer_id, shipping_address, total_cents) VALUES (?, ?, ?)
      `).run(buyer.id, 'Morada fictícia', shirt.price_cents).lastInsertRowid
      db.prepare(`
        INSERT INTO order_items (order_id, product_id, seller_id, product_name, quantity, unit_price_cents)
        SELECT ?, id, seller_id, name, 1, price_cents FROM products WHERE id = ?
      `).run(id, shirt.id)
      assert.equal(itemsForOrder(db, id)[0].subtotal_cents, shirt.price_cents)
      db.prepare('DELETE FROM order_items WHERE order_id = ?').run(id)
    })
    const blocked = { code: 'SQLITE_CONSTRAINT_TRIGGER' }
    assert.throws(create, blocked)
    assert.deepEqual(db.serialize(), before)
    assert.throws(() => db.prepare('UPDATE order_items SET quantity = 7').run(), blocked)
    assert.throws(() => db.prepare('DELETE FROM order_items').run(), blocked)
    assert.throws(() => db.prepare(`
      INSERT OR REPLACE INTO order_items
        (id, order_id, product_id, seller_id, product_name, quantity, unit_price_cents)
      SELECT id, order_id, product_id, seller_id, product_name, quantity + 1, unit_price_cents
      FROM order_items WHERE order_id = ?
    `).run(order.id), blocked)
    assert.deepEqual(db.serialize(), before)
  })

  await t.test('RESTRICT mantém as referências históricas e CASCADE só remove associações dependentes', () => {
    const before = db.serialize()
    assert.throws(() => db.prepare('DELETE FROM orders WHERE id = ?').run(order.id), /FOREIGN KEY/)
    assert.throws(() => db.prepare('DELETE FROM users WHERE id = ?').run(buyer.id), /FOREIGN KEY/)
    assert.throws(() => db.prepare('DELETE FROM users WHERE id = ?').run(seller.id), /FOREIGN KEY/)
    assert.throws(() => db.prepare('DELETE FROM categories WHERE id = ?').run(category.id), /FOREIGN KEY/)
    assert.deepEqual(db.serialize(), before)

    const [cap] = favoritesForBuyer(db, buyer.id)
    insertReview(db, buyer.id, cap, 4, 'Exemplo fictício')
    const history = itemsForOrder(db, order.id)
    assert.equal(db.prepare('DELETE FROM products WHERE id = ?').run(cap).changes, 1)
    assert.deepEqual(reviewsForProduct(db, cap), [])
    assert.ok(!favoritesForBuyer(db, buyer.id).includes(cap))
    assert.deepEqual(itemsForOrder(db, order.id), history)
    assert.deepEqual(db.pragma('foreign_key_check'), [])
  })

  await t.test('encomendas por vendedor, subtotais e histórico após desativação', () => {
    const items = itemsForOrder(db, order.id)
    assert.equal(items.length, 2)
    assert.ok(items.every(item => item.seller_id === seller.id))
    assert.equal(ordersForSeller(db, other.id).some(row => row.id === order.id), false)
    const total = db.prepare('SELECT total_cents FROM orders WHERE id = ?').pluck().get(order.id)
    assert.equal(items.reduce((sum, item) => sum + item.subtotal_cents, 0), total)
    assert.throws(() => db.prepare('DELETE FROM products WHERE id = ?').run(shirt.id), /FOREIGN KEY/)
    db.prepare("UPDATE products SET name = 'Outro', price_cents = 1, is_active = 0 WHERE id = ?").run(shirt.id)
    assert.deepEqual(byCategory(db, category.id), [])
    assert.deepEqual(itemsForOrder(db, order.id), items)
    assert.throws(() => db.prepare('DELETE FROM order_items WHERE order_id = ?').run(order.id),
      { code: 'SQLITE_CONSTRAINT_TRIGGER' })
    assert.deepEqual(itemsForOrder(db, order.id), items)
    assert.equal(db.pragma('integrity_check', { simple: true }), 'ok')
    assert.deepEqual(db.pragma('foreign_key_check'), [])
  })
})
