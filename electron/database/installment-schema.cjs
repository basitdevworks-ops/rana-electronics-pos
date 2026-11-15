function createInstallmentSchema(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS installment_accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_number TEXT NOT NULL UNIQUE COLLATE NOCASE,
      sale_id INTEGER NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL,
      total_price REAL NOT NULL CHECK (total_price >= 0),
      down_payment REAL NOT NULL DEFAULT 0 CHECK (down_payment >= 0),
      financed_amount REAL NOT NULL CHECK (financed_amount >= 0),
      installment_count INTEGER NOT NULL CHECK (installment_count > 0),
      installment_amount REAL NOT NULL CHECK (installment_amount >= 0),
      outstanding_balance REAL NOT NULL CHECK (outstanding_balance >= 0),
      first_due_date TEXT NOT NULL,
      next_due_date TEXT,
      frequency TEXT NOT NULL DEFAULT 'monthly'
        CHECK (frequency IN ('weekly', 'monthly')),
      status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'overdue', 'completed', 'cancelled')),
      guarantor_name TEXT,
      guarantor_phone TEXT,
      guarantor_cnic TEXT,
      notes TEXT,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (sale_id) REFERENCES sales(id) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (customer_id) REFERENCES customers(id) ON UPDATE CASCADE ON DELETE RESTRICT,
      FOREIGN KEY (created_by) REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS installment_schedule (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL,
      installment_number INTEGER NOT NULL,
      due_date TEXT NOT NULL,
      amount REAL NOT NULL CHECK (amount >= 0),
      paid_amount REAL NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'partial', 'paid', 'overdue')),
      paid_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (account_id, installment_number),
      FOREIGN KEY (account_id) REFERENCES installment_accounts(id)
        ON UPDATE CASCADE ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS installment_payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER NOT NULL,
      amount REAL NOT NULL CHECK (amount > 0),
      payment_method TEXT NOT NULL
        CHECK (payment_method IN ('cash', 'easypaisa', 'jazzcash', 'bank_transfer')),
      reference_number TEXT,
      notes TEXT,
      is_down_payment INTEGER NOT NULL DEFAULT 0 CHECK (is_down_payment IN (0, 1)),
      received_by INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (account_id) REFERENCES installment_accounts(id)
        ON UPDATE CASCADE ON DELETE CASCADE,
      FOREIGN KEY (received_by) REFERENCES users(id)
        ON UPDATE CASCADE ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_installment_accounts_number
      ON installment_accounts(account_number);
    CREATE INDEX IF NOT EXISTS idx_installment_accounts_customer
      ON installment_accounts(customer_id);
    CREATE INDEX IF NOT EXISTS idx_installment_accounts_status
      ON installment_accounts(status);
    CREATE INDEX IF NOT EXISTS idx_installment_accounts_next_due
      ON installment_accounts(next_due_date);
    CREATE INDEX IF NOT EXISTS idx_installment_schedule_account
      ON installment_schedule(account_id);
    CREATE INDEX IF NOT EXISTS idx_installment_schedule_due
      ON installment_schedule(due_date);
    CREATE INDEX IF NOT EXISTS idx_installment_payments_account
      ON installment_payments(account_id);
  `);
}

module.exports = { createInstallmentSchema };
