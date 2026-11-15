function createSalesSchema(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      phone TEXT,
      cnic TEXT,
      address TEXT,
      notes TEXT,
      is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_number TEXT NOT NULL UNIQUE COLLATE NOCASE,

      sale_type TEXT NOT NULL DEFAULT 'cash'
        CHECK (sale_type IN ('cash', 'installment')),

      customer_id INTEGER,
      customer_name_snapshot TEXT NOT NULL DEFAULT 'Walk-in Customer',
      customer_phone_snapshot TEXT,

      subtotal REAL NOT NULL DEFAULT 0
        CHECK (subtotal >= 0),

      discount REAL NOT NULL DEFAULT 0
        CHECK (discount >= 0),

      grand_total REAL NOT NULL DEFAULT 0
        CHECK (grand_total >= 0),

      amount_received REAL NOT NULL DEFAULT 0
        CHECK (amount_received >= 0),

      change_due REAL NOT NULL DEFAULT 0
        CHECK (change_due >= 0),

      balance_due REAL NOT NULL DEFAULT 0
        CHECK (balance_due >= 0),

      payment_method TEXT NOT NULL DEFAULT 'cash'
        CHECK (
          payment_method IN (
            'cash',
            'easypaisa',
            'jazzcash',
            'bank_transfer',
            'mixed',
            'installment'
          )
        ),

      status TEXT NOT NULL DEFAULT 'completed'
        CHECK (
          status IN (
            'completed',
            'partially_returned',
            'returned',
            'cancelled'
          )
        ),

      notes TEXT,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

      FOREIGN KEY (customer_id)
        REFERENCES customers(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL,

      FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sale_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,

      product_name_snapshot TEXT NOT NULL,
      product_code_snapshot TEXT NOT NULL,

      serial_id INTEGER,
      serial_number_snapshot TEXT,

      quantity INTEGER NOT NULL
        CHECK (quantity > 0),

      unit_price REAL NOT NULL
        CHECK (unit_price >= 0),

      purchase_price_snapshot REAL NOT NULL DEFAULT 0
        CHECK (purchase_price_snapshot >= 0),

      discount REAL NOT NULL DEFAULT 0
        CHECK (discount >= 0),

      total REAL NOT NULL
        CHECK (total >= 0),

      returned_quantity INTEGER NOT NULL DEFAULT 0
        CHECK (
          returned_quantity >= 0
          AND returned_quantity <= quantity
        ),

      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

      FOREIGN KEY (sale_id)
        REFERENCES sales(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,

      FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

      FOREIGN KEY (serial_id)
        REFERENCES product_serials(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS sale_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sale_id INTEGER NOT NULL,

      amount REAL NOT NULL
        CHECK (amount > 0),

      payment_method TEXT NOT NULL
        CHECK (
          payment_method IN (
            'cash',
            'easypaisa',
            'jazzcash',
            'bank_transfer',
            'mixed',
            'installment'
          )
        ),

      reference_number TEXT,
      notes TEXT,
      received_by INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

      FOREIGN KEY (sale_id)
        REFERENCES sales(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,

      FOREIGN KEY (received_by)
        REFERENCES users(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_customers_name
      ON customers(full_name);

    CREATE INDEX IF NOT EXISTS idx_customers_phone
      ON customers(phone);

    CREATE INDEX IF NOT EXISTS idx_sales_invoice
      ON sales(invoice_number);

    CREATE INDEX IF NOT EXISTS idx_sales_created_at
      ON sales(created_at);

    CREATE INDEX IF NOT EXISTS idx_sales_customer
      ON sales(customer_id);

    CREATE INDEX IF NOT EXISTS idx_sales_status
      ON sales(status);

    CREATE INDEX IF NOT EXISTS idx_sale_items_sale
      ON sale_items(sale_id);

    CREATE INDEX IF NOT EXISTS idx_sale_items_product
      ON sale_items(product_id);

    CREATE INDEX IF NOT EXISTS idx_sale_payments_sale
      ON sale_payments(sale_id);
  `);
}

module.exports = {
  createSalesSchema,
};
