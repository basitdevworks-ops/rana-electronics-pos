function createExpenseSchema(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS expense_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      expense_number TEXT NOT NULL UNIQUE COLLATE NOCASE,
      expense_date TEXT NOT NULL,
      category_id INTEGER,
      title TEXT NOT NULL,
      amount REAL NOT NULL CHECK (amount > 0),
      payment_method TEXT NOT NULL DEFAULT 'cash'
        CHECK (
          payment_method IN (
            'cash',
            'easypaisa',
            'jazzcash',
            'bank_transfer'
          )
        ),
      reference_number TEXT,
      vendor_name TEXT,
      notes TEXT,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (category_id) REFERENCES expense_categories(id)
        ON UPDATE CASCADE ON DELETE SET NULL,
      FOREIGN KEY (created_by) REFERENCES users(id)
        ON UPDATE CASCADE ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_expenses_date
      ON expenses(expense_date);

    CREATE INDEX IF NOT EXISTS idx_expenses_category
      ON expenses(category_id);

    CREATE INDEX IF NOT EXISTS idx_expenses_method
      ON expenses(payment_method);
  `);

  const insertCategory = database.prepare(`
    INSERT OR IGNORE INTO expense_categories (name)
    VALUES (?)
  `);

  const defaultCategories = [
    "Shop Rent",
    "Electricity",
    "Internet",
    "Salaries",
    "Transport",
    "Repairs & Maintenance",
    "Office Supplies",
    "Refreshments",
    "Marketing",
    "Miscellaneous"
  ];

  for (const category of defaultCategories) {
    insertCategory.run(category);
  }
}

module.exports = {
  createExpenseSchema,
};
