function createReturnsSchema(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS returns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,

      return_number TEXT NOT NULL
        UNIQUE COLLATE NOCASE,

      sale_id INTEGER NOT NULL,
      customer_id INTEGER,

      return_type TEXT NOT NULL DEFAULT 'refund'
        CHECK (
          return_type IN (
            'refund',
            'exchange'
          )
        ),

      return_total REAL NOT NULL DEFAULT 0
        CHECK (return_total >= 0),

      refund_amount REAL NOT NULL DEFAULT 0
        CHECK (refund_amount >= 0),

      exchange_credit REAL NOT NULL DEFAULT 0
        CHECK (exchange_credit >= 0),

      refund_method TEXT NOT NULL DEFAULT 'cash'
        CHECK (
          refund_method IN (
            'cash',
            'easypaisa',
            'jazzcash',
            'bank_transfer',
            'store_credit'
          )
        ),

      status TEXT NOT NULL DEFAULT 'completed'
        CHECK (
          status IN (
            'completed',
            'cancelled'
          )
        ),

      notes TEXT,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

      FOREIGN KEY (sale_id)
        REFERENCES sales(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

      FOREIGN KEY (customer_id)
        REFERENCES customers(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL,

      FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS return_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      return_id INTEGER NOT NULL,
      sale_item_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,

      product_name_snapshot TEXT NOT NULL,
      product_code_snapshot TEXT NOT NULL,

      serial_id INTEGER,
      serial_number_snapshot TEXT,

      quantity INTEGER NOT NULL
        CHECK (quantity > 0),

      unit_price REAL NOT NULL
        CHECK (unit_price >= 0),

      total REAL NOT NULL
        CHECK (total >= 0),

      item_condition TEXT NOT NULL DEFAULT 'restock'
        CHECK (
          item_condition IN (
            'restock',
            'damaged',
            'warranty'
          )
        ),

      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

      FOREIGN KEY (return_id)
        REFERENCES returns(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,

      FOREIGN KEY (sale_item_id)
        REFERENCES sale_items(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

      FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

      FOREIGN KEY (serial_id)
        REFERENCES product_serials(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_returns_number
      ON returns(return_number);

    CREATE INDEX IF NOT EXISTS idx_returns_sale
      ON returns(sale_id);

    CREATE INDEX IF NOT EXISTS idx_returns_customer
      ON returns(customer_id);

    CREATE INDEX IF NOT EXISTS idx_returns_created_at
      ON returns(created_at);

    CREATE INDEX IF NOT EXISTS idx_return_items_return
      ON return_items(return_id);

    CREATE INDEX IF NOT EXISTS idx_return_items_sale_item
      ON return_items(sale_item_id);

    CREATE INDEX IF NOT EXISTS idx_return_items_product
      ON return_items(product_id);
  `);
}

module.exports = {
  createReturnsSchema,
};
