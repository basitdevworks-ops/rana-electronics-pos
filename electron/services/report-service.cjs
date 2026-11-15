const {
  initializeDatabase,
} = require("../database/database.cjs");

function cleanDate(value, fallback) {
  if (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.trim())
  ) {
    return value.trim();
  }

  return fallback;
}

function formatDate(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function getDefaultRange() {
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - 29);

  return {
    dateFrom: formatDate(start),
    dateTo: formatDate(end),
  };
}

function tableExists(database, tableName) {
  return Boolean(
    database.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table' AND name = ?
      LIMIT 1
    `).get(tableName),
  );
}

function number(value) {
  return Number(value || 0);
}

function getReport(filters = {}) {
  const database = initializeDatabase();
  const defaults = getDefaultRange();

  const dateFrom = cleanDate(
    filters.dateFrom,
    defaults.dateFrom,
  );

  const dateTo = cleanDate(
    filters.dateTo,
    defaults.dateTo,
  );

  if (dateFrom > dateTo) {
    throw new Error(
      "Start date cannot be after end date.",
    );
  }

  const sales = database.prepare(`
    SELECT
      COUNT(*) AS totalBills,
      COALESCE(SUM(s.grand_total), 0) AS grossSales,
      COALESCE(SUM(s.amount_received), 0) AS amountReceived,
      COALESCE(SUM(s.balance_due), 0) AS salesBalance
    FROM sales s
    WHERE s.status = 'completed'
      AND date(s.created_at, 'localtime')
        BETWEEN ? AND ?
  `).get(dateFrom, dateTo);

  const profit = database.prepare(`
    SELECT
      COALESCE(SUM(
        si.total -
        (si.purchase_price_snapshot * si.quantity)
      ), 0) AS grossProfit
    FROM sale_items si
    INNER JOIN sales s
      ON s.id = si.sale_id
    WHERE s.status = 'completed'
      AND date(s.created_at, 'localtime')
        BETWEEN ? AND ?
  `).get(dateFrom, dateTo);

  const expense = database.prepare(`
    SELECT
      COUNT(*) AS expenseEntries,
      COALESCE(SUM(amount), 0) AS totalExpenses
    FROM expenses
    WHERE expense_date BETWEEN ? AND ?
  `).get(dateFrom, dateTo);

  let purchases = {
    purchaseCount: 0,
    purchaseValue: 0,
    purchasePaid: 0,
    supplierPayable: 0,
  };

  if (tableExists(database, "purchases")) {
    purchases = {
      ...purchases,
      ...database.prepare(`
        SELECT
          COUNT(*) AS purchaseCount,
          COALESCE(SUM(grand_total), 0) AS purchaseValue,
          COALESCE(SUM(amount_paid), 0) AS purchasePaid
        FROM purchases
        WHERE status = 'completed'
          AND purchase_date BETWEEN ? AND ?
      `).get(dateFrom, dateTo),
    };
  }

  if (tableExists(database, "suppliers")) {
    purchases.supplierPayable = number(
      database.prepare(`
        SELECT COALESCE(SUM(current_balance), 0) AS value
        FROM suppliers
        WHERE is_active = 1
      `).get().value,
    );
  }

  let installments = {
    activeAccounts: 0,
    overdueAccounts: 0,
    outstandingInstallments: 0,
  };

  if (tableExists(database, "installment_accounts")) {
    installments = database.prepare(`
      SELECT
        COALESCE(SUM(
          CASE
            WHEN status = 'active'
            THEN 1
            ELSE 0
          END
        ), 0) AS activeAccounts,
        COALESCE(SUM(
          CASE
            WHEN status = 'overdue'
            THEN 1
            ELSE 0
          END
        ), 0) AS overdueAccounts,
        COALESCE(SUM(
          CASE
            WHEN status IN ('active', 'overdue')
            THEN outstanding_balance
            ELSE 0
          END
        ), 0) AS outstandingInstallments
      FROM installment_accounts
    `).get();
  }

  const inventory = database.prepare(`
    SELECT
      COUNT(*) AS totalProducts,
      COALESCE(SUM(stock_quantity), 0) AS stockUnits,
      COALESCE(SUM(
        purchase_price * stock_quantity
      ), 0) AS stockCostValue,
      COALESCE(SUM(
        cash_sale_price * stock_quantity
      ), 0) AS stockSaleValue,
      COALESCE(SUM(
        CASE
          WHEN stock_quantity = 0
          THEN 1
          ELSE 0
        END
      ), 0) AS outOfStockProducts,
      COALESCE(SUM(
        CASE
          WHEN stock_quantity > 0
            AND stock_quantity <= low_stock_limit
          THEN 1
          ELSE 0
        END
      ), 0) AS lowStockProducts
    FROM products
    WHERE is_active = 1
  `).get();

  const dailySales = database.prepare(`
    WITH RECURSIVE dates(day) AS (
      SELECT date(?)
      UNION ALL
      SELECT date(day, '+1 day')
      FROM dates
      WHERE day < date(?)
    )
    SELECT
      dates.day AS date,
      COALESCE(SUM(s.grand_total), 0) AS sales,
      COUNT(s.id) AS bills
    FROM dates
    LEFT JOIN sales s
      ON s.status = 'completed'
      AND date(s.created_at, 'localtime') = dates.day
    GROUP BY dates.day
    ORDER BY dates.day
  `).all(dateFrom, dateTo);

  const categoryExpenses = database.prepare(`
    SELECT
      COALESCE(ec.name, 'Uncategorized') AS category,
      COALESCE(SUM(e.amount), 0) AS amount
    FROM expenses e
    LEFT JOIN expense_categories ec
      ON ec.id = e.category_id
    WHERE e.expense_date BETWEEN ? AND ?
    GROUP BY COALESCE(ec.name, 'Uncategorized')
    ORDER BY amount DESC
    LIMIT 10
  `).all(dateFrom, dateTo);

  const topProducts = database.prepare(`
    SELECT
      si.product_name_snapshot AS productName,
      si.product_code_snapshot AS productCode,
      COALESCE(SUM(si.quantity), 0) AS unitsSold,
      COALESCE(SUM(si.total), 0) AS salesValue,
      COALESCE(SUM(
        si.total -
        (si.purchase_price_snapshot * si.quantity)
      ), 0) AS profit
    FROM sale_items si
    INNER JOIN sales s
      ON s.id = si.sale_id
    WHERE s.status = 'completed'
      AND date(s.created_at, 'localtime')
        BETWEEN ? AND ?
    GROUP BY
      si.product_id,
      si.product_name_snapshot,
      si.product_code_snapshot
    ORDER BY salesValue DESC
    LIMIT 10
  `).all(dateFrom, dateTo);

  const lowStock = database.prepare(`
    SELECT
      product_code AS productCode,
      name,
      stock_quantity AS stockQuantity,
      low_stock_limit AS lowStockLimit,
      cash_sale_price AS cashSalePrice
    FROM products
    WHERE is_active = 1
      AND stock_quantity <= low_stock_limit
    ORDER BY stock_quantity ASC, name COLLATE NOCASE
    LIMIT 20
  `).all();

  const grossProfit = number(profit.grossProfit);
  const totalExpenses = number(expense.totalExpenses);

  return {
    range: {
      dateFrom,
      dateTo,
    },

    summary: {
      ...sales,
      ...profit,
      ...expense,
      ...purchases,
      ...installments,
      ...inventory,
      netProfit: grossProfit - totalExpenses,
    },

    dailySales,
    categoryExpenses,
    topProducts,
    lowStock,
  };
}

module.exports = {
  getReport,
};
