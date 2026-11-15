function createReceiptSettingsSchema(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS receipt_print_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      receipt_type TEXT NOT NULL,
      reference_number TEXT,
      copies_mode TEXT NOT NULL,
      printed_by INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (printed_by) REFERENCES users(id)
        ON UPDATE CASCADE ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_receipt_print_audit_created
      ON receipt_print_audit(created_at);
  `);

  const insert = database.prepare(`
    INSERT OR IGNORE INTO app_settings (
      setting_key,
      setting_value
    )
    VALUES (?, ?)
  `);

  const defaults = {
    receipt_paper_width: "a4",
    receipt_font_size: "normal",
    receipt_header_align: "center",
    receipt_copies_mode: "customer_and_shop",
    receipt_customer_copy_label: "CUSTOMER COPY",
    receipt_shop_copy_label: "SHOP COPY",
    receipt_show_copy_label: "1",
    receipt_show_tagline: "1",
    receipt_show_owner: "1",
    receipt_show_phone: "1",
    receipt_show_address: "1",
    receipt_show_customer_phone: "1",
    receipt_show_item_code: "1",
    receipt_show_serial: "1",
    receipt_show_cashier: "1",
    receipt_show_discount_percent: "1",
    receipt_show_payment_method: "1",
    receipt_show_balance: "1",
    receipt_show_installment_schedule: "1",
    receipt_show_guarantor: "1",
    receipt_show_signature_lines: "1",
    receipt_exchange_policy:
      "Exchange allowed within 3 days with receipt only.",
    receipt_installment_terms:
      "Installments must be paid by the due date. Keep every payment receipt for your record."
  };

  for (const [key, value] of Object.entries(defaults)) {
    insert.run(key, value);
  }
}

module.exports = {
  createReceiptSettingsSchema,
};
