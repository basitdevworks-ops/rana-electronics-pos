function createSettingsSchema(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      setting_key TEXT PRIMARY KEY COLLATE NOCASE,
      setting_value TEXT,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_app_settings_updated
      ON app_settings(updated_at);
  `);

  const insert = database.prepare(`
    INSERT OR IGNORE INTO app_settings (
      setting_key,
      setting_value
    )
    VALUES (?, ?)
  `);

  const defaults = {
    shop_name: "Rana Electronics",
    shop_tagline: "Point of Sale",
    owner_name: "",
    phone: "",
    alternate_phone: "",
    address: "",
    receipt_footer: "Thank you for shopping with Rana Electronics.",
    currency: "PKR",
    low_stock_default: "3",
    backup_directory: "",
    last_backup_at: "",
    last_backup_path: ""
  };

  for (const [key, value] of Object.entries(defaults)) {
    insert.run(key, value);
  }
}

module.exports = {
  createSettingsSchema,
};
