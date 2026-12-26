CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  first_name TEXT NOT NULL CHECK (trim(first_name) <> ''),
  last_name TEXT NOT NULL CHECK (trim(last_name) <> ''),
  email TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (email = trim(email) AND instr(email, '@') > 1),
  password_hash TEXT NOT NULL CHECK (length(password_hash) >= 60),
  role TEXT NOT NULL DEFAULT 'buyer' CHECK (role IN ('buyer', 'seller')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL COLLATE NOCASE UNIQUE CHECK (trim(name) <> ''),
  slug TEXT NOT NULL UNIQUE CHECK (slug <> '' AND slug NOT GLOB '*[^a-z0-9-]*'),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY,
  seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  category_id INTEGER NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (trim(name) <> ''),
  description TEXT NOT NULL,
  price_cents INTEGER NOT NULL CHECK (price_cents >= 0),
  stock INTEGER NOT NULL CHECK (stock >= 0),
  image_path TEXT,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY,
  buyer_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'shipped', 'delivered', 'cancelled')),
  shipping_address TEXT NOT NULL CHECK (trim(shipping_address) <> ''),
  total_cents INTEGER NOT NULL CHECK (total_cents >= 0),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
) STRICT;

CREATE TABLE IF NOT EXISTS order_items (
  id INTEGER PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  product_name TEXT NOT NULL CHECK (trim(product_name) <> ''),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price_cents INTEGER NOT NULL CHECK (unit_price_cents >= 0),
  subtotal_cents INTEGER GENERATED ALWAYS AS (quantity * unit_price_cents) STORED NOT NULL
) STRICT;

CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (user_id, product_id)
) STRICT;

CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, product_id)
) STRICT;

CREATE INDEX IF NOT EXISTS products_category ON products(category_id, is_active, price_cents);
CREATE INDEX IF NOT EXISTS products_seller ON products(seller_id, is_active);
CREATE INDEX IF NOT EXISTS orders_buyer ON orders(buyer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS items_product ON order_items(product_id);
CREATE INDEX IF NOT EXISTS items_seller ON order_items(seller_id, order_id);
CREATE INDEX IF NOT EXISTS reviews_product ON reviews(product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS favorites_product ON favorites(product_id);

-- Uma chave estrangeira confirma a existência do utilizador, mas não o seu perfil.
CREATE TRIGGER IF NOT EXISTS fixed_role BEFORE UPDATE OF role ON users
WHEN NEW.role <> OLD.role
BEGIN
  SELECT RAISE(ABORT, 'Perfil imutável');
END;

CREATE TRIGGER IF NOT EXISTS product_seller BEFORE INSERT ON products
WHEN (SELECT role FROM users WHERE id = NEW.seller_id) <> 'seller'
BEGIN
  SELECT RAISE(ABORT, 'Vendedor inválido');
END;

CREATE TRIGGER IF NOT EXISTS fixed_seller BEFORE UPDATE OF seller_id ON products
WHEN NEW.seller_id <> OLD.seller_id
BEGIN
  SELECT RAISE(ABORT, 'Vendedor imutável');
END;

CREATE TRIGGER IF NOT EXISTS order_buyer BEFORE INSERT ON orders
WHEN (SELECT role FROM users WHERE id = NEW.buyer_id) <> 'buyer'
BEGIN
  SELECT RAISE(ABORT, 'Comprador inválido');
END;

CREATE TRIGGER IF NOT EXISTS order_buyer_update BEFORE UPDATE OF buyer_id ON orders
WHEN (SELECT role FROM users WHERE id = NEW.buyer_id) <> 'buyer'
BEGIN
  SELECT RAISE(ABORT, 'Comprador inválido');
END;

CREATE TRIGGER IF NOT EXISTS item_snapshot BEFORE INSERT ON order_items
WHEN EXISTS (
  SELECT 1 FROM products WHERE id = NEW.product_id
    AND (seller_id <> NEW.seller_id OR name <> NEW.product_name OR price_cents <> NEW.unit_price_cents)
)
BEGIN
  SELECT RAISE(ABORT, 'Linha incompatível com o produto');
END;

CREATE TRIGGER IF NOT EXISTS fixed_item BEFORE UPDATE ON order_items
BEGIN
  SELECT RAISE(ABORT, 'Linha histórica imutável');
END;

CREATE TRIGGER IF NOT EXISTS prevent_item_delete BEFORE DELETE ON order_items
BEGIN
  SELECT RAISE(ABORT, 'Não é possível eliminar uma linha histórica');
END;

CREATE TRIGGER IF NOT EXISTS review_buyer BEFORE INSERT ON reviews
WHEN (SELECT role FROM users WHERE id = NEW.user_id) <> 'buyer'
BEGIN
  SELECT RAISE(ABORT, 'Apenas compradores podem avaliar');
END;

CREATE TRIGGER IF NOT EXISTS favorite_buyer BEFORE INSERT ON favorites
WHEN (SELECT role FROM users WHERE id = NEW.user_id) <> 'buyer'
BEGIN
  SELECT RAISE(ABORT, 'Apenas compradores podem guardar favoritos');
END;

CREATE TRIGGER IF NOT EXISTS fixed_review_author BEFORE UPDATE OF user_id ON reviews
WHEN NEW.user_id <> OLD.user_id
BEGIN
  SELECT RAISE(ABORT, 'Autor imutável');
END;

CREATE TRIGGER IF NOT EXISTS fixed_favorite_owner BEFORE UPDATE OF user_id ON favorites
WHEN NEW.user_id <> OLD.user_id
BEGIN
  SELECT RAISE(ABORT, 'Titular imutável');
END;
