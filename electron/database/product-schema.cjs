function createProductSchema(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      description TEXT,
      is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS brands (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      description TEXT,
      is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,

      product_code TEXT NOT NULL
        UNIQUE COLLATE NOCASE,

      barcode TEXT
        UNIQUE COLLATE NOCASE,

      name TEXT NOT NULL,
      category_id INTEGER,
      brand_id INTEGER,

      model TEXT,
      variant TEXT,
      color TEXT,
      rack_location TEXT,

      purchase_price REAL NOT NULL DEFAULT 0
        CHECK (purchase_price >= 0),

      cash_sale_price REAL NOT NULL DEFAULT 0
        CHECK (cash_sale_price >= 0),

      installment_sale_price REAL NOT NULL DEFAULT 0
        CHECK (installment_sale_price >= 0),

      stock_quantity INTEGER NOT NULL DEFAULT 0
        CHECK (stock_quantity >= 0),

      low_stock_limit INTEGER NOT NULL DEFAULT 0
        CHECK (low_stock_limit >= 0),

      track_serials INTEGER NOT NULL DEFAULT 0
        CHECK (track_serials IN (0, 1)),

      warranty_duration TEXT,
      notes TEXT,

      is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),

      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

      FOREIGN KEY (category_id)
        REFERENCES categories(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL,

      FOREIGN KEY (brand_id)
        REFERENCES brands(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS product_serials (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,

      serial_number TEXT NOT NULL
        UNIQUE COLLATE NOCASE,

      status TEXT NOT NULL DEFAULT 'available'
        CHECK (
          status IN (
            'available',
            'sold',
            'returned',
            'damaged',
            'warranty'
          )
        ),

      notes TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

      FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS stock_movements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,

      movement_type TEXT NOT NULL
        CHECK (
          movement_type IN (
            'opening',
            'purchase',
            'sale',
            'return',
            'adjustment_in',
            'adjustment_out',
            'damaged',
            'warranty'
          )
        ),

      quantity INTEGER NOT NULL
        CHECK (quantity > 0),

      previous_stock INTEGER NOT NULL
        CHECK (previous_stock >= 0),

      new_stock INTEGER NOT NULL
        CHECK (new_stock >= 0),

      reference_type TEXT,
      reference_id INTEGER,
      notes TEXT,
      created_by INTEGER,

      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

      FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

      FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_products_name
      ON products(name);

    CREATE INDEX IF NOT EXISTS idx_products_code
      ON products(product_code);

    CREATE INDEX IF NOT EXISTS idx_products_barcode
      ON products(barcode);

    CREATE INDEX IF NOT EXISTS idx_products_category
      ON products(category_id);

    CREATE INDEX IF NOT EXISTS idx_products_brand
      ON products(brand_id);

    CREATE INDEX IF NOT EXISTS idx_products_active
      ON products(is_active);

    CREATE INDEX IF NOT EXISTS idx_product_serials_product
      ON product_serials(product_id);

    CREATE INDEX IF NOT EXISTS idx_product_serials_status
      ON product_serials(status);

    CREATE INDEX IF NOT EXISTS idx_stock_movements_product
      ON stock_movements(product_id);

    CREATE INDEX IF NOT EXISTS idx_stock_movements_date
      ON stock_movements(created_at);
  `);

  const defaultCategories = [
    "Mobile Phones",
    "LED TVs",
    "Refrigerators",
    "Air Conditioners",
    "Washing Machines",
    "Laptops",
    "Computers",
    "Fans",
    "Speakers",
    "Kitchen Appliances",
    "Home Appliances",
    "UPS",
    "Batteries",
    "Solar Products",
    "CCTV Equipment",
    "Accessories"
  ];

  const insertCategory = database.prepare(`
    INSERT OR IGNORE INTO categories (
      name,
      is_active
    )
    VALUES (?, 1)
  `);

  const seedCategories = database.transaction(
    (categories) => {
      for (const category of categories) {
        insertCategory.run(category);
      }
    },
  );

  seedCategories(defaultCategories);
}

module.exports = {
  createProductSchema,
};
