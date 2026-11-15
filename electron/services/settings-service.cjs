const {
  initializeDatabase,
} = require("../database/database.cjs");

function cleanText(value) {
  return typeof value === "string"
    ? value.trim()
    : "";
}

function tableExists(database, tableName) {
  return Boolean(
    database.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table'
        AND name = ?
      LIMIT 1
    `).get(tableName),
  );
}

function getSettingsObject(database) {
  const rows = database.prepare(`
    SELECT
      setting_key AS key,
      setting_value AS value
    FROM app_settings
    WHERE setting_key NOT IN ('admin_cnic_hash', 'admin_cnic_first4', 'admin_cnic_last4')
    ORDER BY setting_key
  `).all();

  return Object.fromEntries(
    rows.map((row) => [
      row.key,
      row.value ?? "",
    ]),
  );
}

function getSettings() {
  const database = initializeDatabase();

  return {
    settings: getSettingsObject(database),
  };
}

function updateSettings(payload = {}) {
  const database = initializeDatabase();

  const allowedKeys = [
    "shop_name",
    "shop_tagline",
    "owner_name",
    "phone",
    "alternate_phone",
    "address",
    "receipt_footer",
    "currency",
    "low_stock_default",
    "backup_directory",
    "receipt_paper_width",
    "receipt_font_size",
    "receipt_header_align",
    "receipt_copies_mode",
    "receipt_customer_copy_label",
    "receipt_shop_copy_label",
    "receipt_show_copy_label",
    "receipt_show_tagline",
    "receipt_show_owner",
    "receipt_show_phone",
    "receipt_show_address",
    "receipt_show_customer_phone",
    "receipt_show_item_code",
    "receipt_show_serial",
    "receipt_show_cashier",
    "receipt_show_discount_percent",
    "receipt_show_payment_method",
    "receipt_show_balance",
    "receipt_show_installment_schedule",
    "receipt_show_guarantor",
    "receipt_show_signature_lines",
    "receipt_exchange_policy",
    "receipt_installment_terms",
  ];

  const upsert = database.prepare(`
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
  `);

  const transaction = database.transaction(() => {
    for (const key of allowedKeys) {
      if (Object.prototype.hasOwnProperty.call(payload, key)) {
        upsert.run(
          key,
          cleanText(String(payload[key] ?? "")),
        );
      }
    }
  });

  transaction();

  return {
    success: true,
    settings: getSettingsObject(database),
    message: "Business settings saved successfully.",
  };
}

function getDashboard() {
  const database = initializeDatabase();

  const sales = database.prepare(`
    SELECT
      COALESCE(SUM(
        CASE
          WHEN date(created_at, 'localtime') =
            date('now', 'localtime')
          THEN grand_total
          ELSE 0
        END
      ), 0) AS todaySales,

      COALESCE(SUM(
        CASE
          WHEN date(created_at, 'localtime') =
            date('now', 'localtime')
          THEN amount_received
          ELSE 0
        END
      ), 0) AS todayNetCash,

      COALESCE(SUM(
        CASE
          WHEN date(created_at, 'localtime') =
            date('now', 'localtime')
          THEN 1
          ELSE 0
        END
      ), 0) AS totalBillsToday

    FROM sales
    WHERE status = 'completed'
  `).get();

  const profit = database.prepare(`
    SELECT
      COALESCE(SUM(
        CASE
          WHEN date(s.created_at, 'localtime') =
            date('now', 'localtime')
          THEN
            si.total -
            (si.purchase_price_snapshot * si.quantity)
          ELSE 0
        END
      ), 0) AS todayProfit
    FROM sale_items si
    INNER JOIN sales s
      ON s.id = si.sale_id
    WHERE s.status = 'completed'
  `).get();

  const inventory = database.prepare(`
    SELECT
      COUNT(*) AS totalProducts,
      COALESCE(SUM(stock_quantity), 0) AS totalStockUnits,
      COALESCE(SUM(
        purchase_price * stock_quantity
      ), 0) AS totalStockValue,
      COALESCE(SUM(
        CASE
          WHEN stock_quantity > 0
            AND stock_quantity <= low_stock_limit
          THEN 1
          ELSE 0
        END
      ), 0) AS lowStockItems,
      COALESCE(SUM(
        CASE
          WHEN stock_quantity = 0
          THEN 1
          ELSE 0
        END
      ), 0) AS outOfStockItems
    FROM products
    WHERE is_active = 1
  `).get();

  let returns = {
    todayReturns: 0,
    todayReturnValue: 0,
  };

  if (tableExists(database, "returns")) {
    returns = database.prepare(`
      SELECT
        COUNT(*) AS todayReturns,
        COALESCE(SUM(refund_amount), 0) AS todayReturnValue
      FROM returns
      WHERE date(created_at, 'localtime') =
        date('now', 'localtime')
    `).get();
  }

  let installments = {
    outstandingInstallments: 0,
    dueTodayCount: 0,
    overdueCount: 0,
  };

  let dueToday = [];
  let overdueAccounts = [];

  if (tableExists(database, "installment_accounts")) {
    installments = database.prepare(`
      SELECT
        COALESCE(SUM(
          CASE
            WHEN status IN ('active', 'overdue')
            THEN outstanding_balance
            ELSE 0
          END
        ), 0) AS outstandingInstallments,

        COALESCE(SUM(
          CASE
            WHEN next_due_date =
              date('now', 'localtime')
              AND status IN ('active', 'overdue')
            THEN 1
            ELSE 0
          END
        ), 0) AS dueTodayCount,

        COALESCE(SUM(
          CASE
            WHEN status = 'overdue'
            THEN 1
            ELSE 0
          END
        ), 0) AS overdueCount

      FROM installment_accounts
    `).get();

    dueToday = database.prepare(`
      SELECT
        ia.id AS accountId,
        ia.account_number AS accountNumber,
        c.full_name AS customerName,
        c.phone AS customerPhone,
        ia.installment_amount AS dueAmount,
        ia.next_due_date AS dueDate,
        (
          SELECT GROUP_CONCAT(productName, ', ')
          FROM (
            SELECT DISTINCT
              si.product_name_snapshot AS productName
            FROM sale_items si
            WHERE si.sale_id = ia.sale_id
          )
        ) AS productName
      FROM installment_accounts ia
      INNER JOIN customers c
        ON c.id = ia.customer_id
      WHERE ia.next_due_date =
        date('now', 'localtime')
        AND ia.status IN ('active', 'overdue')
      ORDER BY c.full_name COLLATE NOCASE
      LIMIT 20
    `).all();

    overdueAccounts = database.prepare(`
      SELECT
        ia.id AS accountId,
        ia.account_number AS accountNumber,
        c.full_name AS customerName,
        c.phone AS customerPhone,
        ia.next_due_date AS dueDate,
        ia.outstanding_balance AS outstandingBalance
      FROM installment_accounts ia
      INNER JOIN customers c
        ON c.id = ia.customer_id
      WHERE ia.status = 'overdue'
      ORDER BY ia.next_due_date, c.full_name COLLATE NOCASE
      LIMIT 20
    `).all();
  }

  const lowStockProducts = database.prepare(`
    SELECT
      id,
      product_code AS productCode,
      name,
      stock_quantity AS stockQuantity,
      low_stock_limit AS lowStockLimit,
      purchase_price AS purchasePrice,
      cash_sale_price AS cashSalePrice
    FROM products
    WHERE is_active = 1
      AND stock_quantity <= low_stock_limit
    ORDER BY stock_quantity ASC, name COLLATE NOCASE
    LIMIT 20
  `).all();

  const recentSales = database.prepare(`
    SELECT
      s.id,
      s.invoice_number AS invoiceNumber,
      s.customer_name_snapshot AS customerName,
      s.grand_total AS grandTotal,
      s.payment_method AS paymentMethod,
      s.created_at AS createdAt
    FROM sales s
    WHERE s.status = 'completed'
    ORDER BY s.id DESC
    LIMIT 8
  `).all();

  const settings = getSettingsObject(database);

  return {
    summary: {
      ...sales,
      ...profit,
      ...inventory,
      ...returns,
      ...installments,
    },
    dueToday,
    overdueAccounts,
    lowStockProducts,
    recentSales,
    settings,
  };
}

module.exports = {
  getSettings,
  updateSettings,
  getDashboard,
};
