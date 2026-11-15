const {
  initializeDatabase,
} = require("../database/database.cjs");

const {
  hashPassword,
} = require("../security/password.cjs");

function cleanText(value) {
  return typeof value === "string"
    ? value.trim()
    : "";
}

function normalizeCnic(value) {
  return cleanText(value).replace(/\D/g, "");
}

function ensureSetupSchema(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      setting_key TEXT PRIMARY KEY COLLATE NOCASE,
      setting_value TEXT,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);

  database.prepare(`
    INSERT OR IGNORE INTO app_settings (
      setting_key,
      setting_value
    )
    VALUES ('first_time_setup_completed', '0')
  `).run();
}

function getSetting(database, key) {
  return database.prepare(`
    SELECT setting_value AS value
    FROM app_settings
    WHERE setting_key = ?
    LIMIT 1
  `).get(key)?.value || "";
}

function saveSetting(database, key, value) {
  database.prepare(`
    INSERT INTO app_settings (
      setting_key,
      setting_value,
      updated_at
    )
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(setting_key)
    DO UPDATE SET
      setting_value = excluded.setting_value,
      updated_at = CURRENT_TIMESTAMP
  `).run(key, String(value ?? ""));
}

function getFirstTimeSetupStatus() {
  const database = initializeDatabase();
  ensureSetupSchema(database);

  const completed =
    getSetting(
      database,
      "first_time_setup_completed",
    ) === "1";

  const activeAdmin = database.prepare(`
    SELECT id
    FROM users
    WHERE role = 'admin'
      AND is_active = 1
    ORDER BY id
    LIMIT 1
  `).get();

  if (!completed && activeAdmin) {
    saveSetting(
      database,
      "first_time_setup_completed",
      "1",
    );

    saveSetting(
      database,
      "first_time_setup_completed_at",
      new Date().toISOString(),
    );

    return {
      success: true,
      required: false,
      migratedExistingInstallation: true,
    };
  }

  return {
    success: true,
    required: !completed,
    migratedExistingInstallation: false,
  };
}

function validateSetup(payload = {}) {
  const shopName = cleanText(payload.shopName);
  const adminFullName = cleanText(payload.adminFullName);
  const adminUsername = cleanText(payload.adminUsername);
  const adminCnic = normalizeCnic(payload.adminCnic);
  const adminPassword =
    typeof payload.adminPassword === "string"
      ? payload.adminPassword
      : "";
  const adminConfirmPassword =
    typeof payload.adminConfirmPassword === "string"
      ? payload.adminConfirmPassword
      : "";

  const cashierFullName = cleanText(payload.cashierFullName);
  const cashierUsername = cleanText(payload.cashierUsername);
  const cashierPassword =
    typeof payload.cashierPassword === "string"
      ? payload.cashierPassword
      : "";
  const cashierConfirmPassword =
    typeof payload.cashierConfirmPassword === "string"
      ? payload.cashierConfirmPassword
      : "";

  if (shopName.length < 2) {
    throw new Error("Enter the shop name.");
  }

  if (adminFullName.length < 2) {
    throw new Error("Enter the administrator's full name.");
  }

  if (adminUsername.length < 3) {
    throw new Error("Admin username must contain at least 3 characters.");
  }

  if (!/^[a-zA-Z0-9._-]+$/.test(adminUsername)) {
    throw new Error("Admin username can only contain letters, numbers, dot, underscore or hyphen.");
  }

  if (adminCnic.length !== 13) {
    throw new Error("Enter the complete 13-digit administrator CNIC.");
  }

  if (adminPassword.length < 8) {
    throw new Error("Admin password must contain at least 8 characters.");
  }

  if (adminPassword !== adminConfirmPassword) {
    throw new Error("Admin password and confirmation do not match.");
  }

  if (cashierFullName.length < 2) {
    throw new Error("Enter the cashier's full name.");
  }

  if (cashierUsername.length < 3) {
    throw new Error("Cashier username must contain at least 3 characters.");
  }

  if (!/^[a-zA-Z0-9._-]+$/.test(cashierUsername)) {
    throw new Error("Cashier username can only contain letters, numbers, dot, underscore or hyphen.");
  }

  if (cashierUsername.toLowerCase() === adminUsername.toLowerCase()) {
    throw new Error("Admin and Cashier usernames must be different.");
  }

  if (cashierPassword.length < 8) {
    throw new Error("Cashier password must contain at least 8 characters.");
  }

  if (cashierPassword !== cashierConfirmPassword) {
    throw new Error("Cashier password and confirmation do not match.");
  }

  return {
    shopName,
    adminFullName,
    adminUsername,
    adminCnic,
    adminPassword,
    cashierFullName,
    cashierUsername,
    cashierPassword,
  };
}

function completeFirstTimeSetup(payload = {}) {
  const data = validateSetup(payload);
  const database = initializeDatabase();
  ensureSetupSchema(database);

  const alreadyCompleted =
    getSetting(
      database,
      "first_time_setup_completed",
    ) === "1";

  const activeAdmin = database.prepare(`
    SELECT id
    FROM users
    WHERE role = 'admin'
      AND is_active = 1
    ORDER BY id
    LIMIT 1
  `).get();

  if (alreadyCompleted || activeAdmin) {
    throw new Error("First-time setup has already been completed on this computer.");
  }

  const transaction = database.transaction(() => {
    database.prepare(`
      DELETE FROM users
      WHERE role IN ('admin', 'cashier')
    `).run();

    database.prepare(`
      INSERT INTO users (
        full_name,
        username,
        password_hash,
        role,
        is_active
      )
      VALUES (?, ?, ?, 'admin', 1)
    `).run(
      data.adminFullName,
      data.adminUsername,
      hashPassword(data.adminPassword),
    );

    database.prepare(`
      INSERT INTO users (
        full_name,
        username,
        password_hash,
        role,
        is_active
      )
      VALUES (?, ?, ?, 'cashier', 1)
    `).run(
      data.cashierFullName,
      data.cashierUsername,
      hashPassword(data.cashierPassword),
    );

    saveSetting(database, "shop_name", data.shopName);
    saveSetting(database, "owner_name", data.adminFullName);
    saveSetting(
      database,
      "admin_cnic_hash",
      hashPassword(data.adminCnic),
    );
    saveSetting(
      database,
      "admin_cnic_last4",
      data.adminCnic.slice(-4),
    );
    saveSetting(database, "cashier_configured", "1");
    saveSetting(
      database,
      "first_time_setup_completed",
      "1",
    );
    saveSetting(
      database,
      "first_time_setup_completed_at",
      new Date().toISOString(),
    );
  });

  transaction();

  return {
    success: true,
    message: "Setup completed successfully. Sign in with the Admin or Cashier account you just created.",
  };
}

module.exports = {
  getFirstTimeSetupStatus,
  completeFirstTimeSetup,
};
