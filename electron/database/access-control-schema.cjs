const crypto = require("node:crypto");

const {
  hashPassword,
} = require("../security/password.cjs");

function createAccessControlSchema(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS auth_reset_attempts (
      reset_key TEXT PRIMARY KEY COLLATE NOCASE,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until TEXT,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS auth_reset_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_type TEXT NOT NULL
        CHECK (account_type IN ('admin', 'cashier')),
      target_username TEXT,
      verification_result TEXT NOT NULL
        CHECK (verification_result IN ('success', 'failed')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_auth_reset_audit_created
      ON auth_reset_audit(created_at);
  `);

  const insertSetting = database.prepare(`
    INSERT OR IGNORE INTO app_settings (
      setting_key,
      setting_value
    )
    VALUES (?, ?)
  `);

  insertSetting.run(
    "admin_cnic_hash",
    "",
  );

  insertSetting.run(
    "admin_cnic_first4",
    "",
  );

  insertSetting.run(
    "admin_cnic_last4",
    "",
  );

  insertSetting.run(
    "cashier_configured",
    "0",
  );

  const admin = database.prepare(`
    SELECT id
    FROM users
    WHERE role = 'admin'
    ORDER BY is_active DESC, id
    LIMIT 1
  `).get();

  if (admin) {
    database.prepare(`
      UPDATE users
      SET
        is_active = 0,
        updated_at = CURRENT_TIMESTAMP
      WHERE role = 'admin'
        AND id <> ?
    `).run(admin.id);
  }

  database.prepare(`
    UPDATE users
    SET
      is_active = 0,
      updated_at = CURRENT_TIMESTAMP
    WHERE role IN ('manager', 'staff')
  `).run();

  const cashier = database.prepare(`
    SELECT id
    FROM users
    WHERE role = 'cashier'
    ORDER BY is_active DESC, id
    LIMIT 1
  `).get();

  if (cashier) {
    database.prepare(`
      UPDATE users
      SET
        is_active = 0,
        updated_at = CURRENT_TIMESTAMP
      WHERE role = 'cashier'
        AND id <> ?
    `).run(cashier.id);
  } else {
    const randomPassword =
      crypto.randomBytes(32).toString("hex");

    database.prepare(`
      INSERT INTO users (
        full_name,
        username,
        password_hash,
        role,
        is_active
      )
      VALUES (
        'Cashier',
        'cashier',
        ?,
        'cashier',
        0
      )
    `).run(
      hashPassword(randomPassword),
    );
  }
}

module.exports = {
  createAccessControlSchema,
};
