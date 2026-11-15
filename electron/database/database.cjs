const fs = require("node:fs");
const path = require("node:path");
const { app } = require("electron");
const Database = require("better-sqlite3");

const {
  createProductSchema,
} = require("./product-schema.cjs");

const {
  createSalesSchema,
} = require("./sales-schema.cjs");

const {
  createReturnsSchema,
} = require("./returns-schema.cjs");

const {
  createPurchaseSchema,
} = require("./purchase-schema.cjs");

const {
  createExpenseSchema,
} = require("./expense-schema.cjs");

const {
  createSettingsSchema,
} = require("./settings-schema.cjs");

const {
  createReceiptSettingsSchema,
} = require("./receipt-settings-schema.cjs");

const {
  createAccessControlSchema,
} = require("./access-control-schema.cjs");

const {
  createInstallmentSchema,
} = require("./installment-schema.cjs");

let database = null;

function getDatabasePath() {
  const dataDirectory = path.join(
    app.getPath("userData"),
    "data",
  );

  fs.mkdirSync(dataDirectory, {
    recursive: true,
  });

  return path.join(
    dataDirectory,
    "rana-electronics.db",
  );
}

function initializeDatabase() {
  if (database) {
    return database;
  }

  database = new Database(getDatabasePath());

  database.pragma("journal_mode = WAL");
  database.pragma("foreign_keys = ON");
  database.pragma("busy_timeout = 5000");

  database.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,

      role TEXT NOT NULL DEFAULT 'staff'
        CHECK (
          role IN (
            'admin',
            'manager',
            'cashier',
            'staff'
          )
        ),

      is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),

      remember_token_hash TEXT,
      last_login_at TEXT,

      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_users_username
      ON users(username);

    CREATE INDEX IF NOT EXISTS idx_users_active
      ON users(is_active);
  `);

  createProductSchema(database);
  createSalesSchema(database);
  createReturnsSchema(database);
  createPurchaseSchema(database);
  createExpenseSchema(database);
  createSettingsSchema(database);
  createReceiptSettingsSchema(database);
  createAccessControlSchema(database);
  createInstallmentSchema(database);

  return database;
}

function closeDatabase() {
  if (!database) {
    return;
  }

  database.close();
  database = null;
}

module.exports = {
  initializeDatabase,
  closeDatabase,
  getDatabasePath,
};
