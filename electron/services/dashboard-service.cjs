const {
  initializeDatabase,
} = require("../database/database.cjs");

function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(
    date.getMonth() + 1,
  ).padStart(2, "0");
  const day = String(
    date.getDate(),
  ).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function tableExists(database, tableName) {
  return Boolean(
    database.prepare(`
      SELECT 1
      FROM sqlite_master
      WHERE type = 'table'
        AND name = ?
      LIMIT 1
    `).get(tableName),
  );
}

function getColumns(database, tableName) {
  if (!tableExists(database, tableName)) {
    return new Set();
  }

  return new Set(
    database
      .prepare(
        `PRAGMA table_info("${tableName}")`,
      )
      .all()
      .map((column) => column.name),
  );
}

function firstExistingColumn(columns, candidates) {
  return candidates.find(
    (column) => columns.has(column),
  ) || null;
}

function numberValue(value) {
  const parsed = Number(value);

  return Number.isFinite(parsed)
    ? parsed
    : 0;
}

function getSalesSummary(database, today) {
  if (!tableExists(database, "sales")) {
    return {
      salesToday: 0,
      profitToday: 0,
      moneyReceivedToday: 0,
      billsToday: 0,
    };
  }

  const summary = database.prepare(`
    SELECT
      COALESCE(
        SUM(s.grand_total),
        0
      ) AS salesToday,

      COALESCE(
        SUM(
          MAX(
            0,
            COALESCE(
              s.amount_received,
              0
            )
            -
            COALESCE(
              s.change_due,
              0
            )
          )
        ),
        0
      ) AS moneyReceivedToday,

      COUNT(*) AS billsToday

    FROM sales s

    WHERE
      date(
        s.created_at,
        'localtime'
      ) = ?

      AND lower(
        COALESCE(
          s.sale_type,
          'cash'
        )
      ) <> 'installment'

      AND COALESCE(
        s.status,
        'completed'
      ) NOT IN (
        'cancelled',
        'void'
      )
  `).get(today);

  let profitToday = 0;

  if (tableExists(database, "sale_items")) {
    const row = database.prepare(`
      SELECT
        COALESCE(
          SUM(saleProfit),
          0
        ) AS value

      FROM (
        SELECT
          s.id,

          COALESCE(
            SUM(
              COALESCE(
                si.total,
                0
              )
              -
              (
                COALESCE(
                  si.purchase_price_snapshot,
                  0
                )
                *
                COALESCE(
                  si.quantity,
                  0
                )
              )
            ),
            0
          )
          -
          COALESCE(
            s.discount,
            0
          ) AS saleProfit

        FROM sales s

        LEFT JOIN sale_items si
          ON si.sale_id = s.id

        WHERE
          date(
            s.created_at,
            'localtime'
          ) = ?

          AND lower(
            COALESCE(
              s.sale_type,
              'cash'
            )
          ) <> 'installment'

          AND COALESCE(
            s.status,
            'completed'
          ) NOT IN (
            'cancelled',
            'void'
          )

        GROUP BY s.id
      )
    `).get(today);

    profitToday =
      numberValue(row.value);
  }

  return {
    salesToday:
      numberValue(
        summary.salesToday,
      ),

    profitToday,

    moneyReceivedToday:
      numberValue(
        summary.moneyReceivedToday,
      ),

    billsToday:
      numberValue(
        summary.billsToday,
      ),
  };
}

function getReturnsSummary(database, today) {
  if (!tableExists(database, "returns")) {
    return {
      returnsToday: 0,
      returnValueToday: 0,
      refundCashToday: 0,
      returnedProfitToday: 0,
      directReturnValueToday: 0,
      directReturnedProfitToday: 0,
    };
  }

  const summary = database.prepare(`
    SELECT
      COUNT(*) AS returnsToday,

      COALESCE(
        SUM(r.return_total),
        0
      ) AS returnValueToday,

      COALESCE(
        SUM(r.refund_amount),
        0
      ) AS refundCashToday

    FROM returns r

    WHERE
      date(
        r.created_at,
        'localtime'
      ) = ?

      AND COALESCE(
        r.status,
        'completed'
      ) = 'completed'
  `).get(today);

  const directSummary = database.prepare(`
    SELECT
      COALESCE(
        SUM(r.return_total),
        0
      ) AS directReturnValueToday

    FROM returns r

    INNER JOIN sales s
      ON s.id = r.sale_id

    WHERE
      date(
        r.created_at,
        'localtime'
      ) = ?

      AND COALESCE(
        r.status,
        'completed'
      ) = 'completed'

      AND lower(
        COALESCE(
          s.sale_type,
          'cash'
        )
      ) <> 'installment'
  `).get(today);

  let returnedProfitToday = 0;
  let directReturnedProfitToday = 0;

  if (
    tableExists(database, "return_items") &&
    tableExists(database, "sale_items")
  ) {
    const profitSummary = database.prepare(`
      SELECT
        COALESCE(
          SUM(
            ri.total
            -
            (
              COALESCE(
                si.purchase_price_snapshot,
                0
              )
              *
              ri.quantity
            )
          ),
          0
        ) AS returnedProfitToday,

        COALESCE(
          SUM(
            CASE
              WHEN lower(
                COALESCE(
                  original_sale.sale_type,
                  'cash'
                )
              ) <> 'installment'
              THEN
                ri.total
                -
                (
                  COALESCE(
                    si.purchase_price_snapshot,
                    0
                  )
                  *
                  ri.quantity
                )
              ELSE 0
            END
          ),
          0
        ) AS directReturnedProfitToday

      FROM returns r

      INNER JOIN sales original_sale
        ON original_sale.id = r.sale_id

      INNER JOIN return_items ri
        ON ri.return_id = r.id

      INNER JOIN sale_items si
        ON si.id = ri.sale_item_id

      WHERE
        date(
          r.created_at,
          'localtime'
        ) = ?

        AND COALESCE(
          r.status,
          'completed'
        ) = 'completed'
    `).get(today);

    returnedProfitToday =
      numberValue(
        profitSummary.returnedProfitToday,
      );

    directReturnedProfitToday =
      numberValue(
        profitSummary.directReturnedProfitToday,
      );
  }

  return {
    returnsToday:
      numberValue(
        summary.returnsToday,
      ),

    returnValueToday:
      numberValue(
        summary.returnValueToday,
      ),

    refundCashToday:
      numberValue(
        summary.refundCashToday,
      ),

    returnedProfitToday,

    directReturnValueToday:
      numberValue(
        directSummary.directReturnValueToday,
      ),

    directReturnedProfitToday,
  };
}

function getExpensesToday(database, today) {
  if (!tableExists(database, "expenses")) {
    return 0;
  }

  const columns =
    getColumns(database, "expenses");

  const amountColumn =
    firstExistingColumn(
      columns,
      [
        "amount",
        "expense_amount",
      ],
    );

  const dateColumn =
    firstExistingColumn(
      columns,
      [
        "expense_date",
        "created_at",
        "date",
      ],
    );

  if (!amountColumn) {
    return 0;
  }

  const dateFilter =
    dateColumn
      ? (
          dateColumn === "expense_date"
            ? `date(${dateColumn}) = ?`
            : `date(${dateColumn}, 'localtime') = ?`
        )
      : "1 = 1";

  const params =
    dateColumn
      ? [today]
      : [];

  const row = database.prepare(`
    SELECT
      COALESCE(
        SUM(${amountColumn}),
        0
      ) AS value

    FROM expenses

    WHERE ${dateFilter}
  `).get(...params);

  return numberValue(row.value);
}

function getInstallmentReceiptsToday(
  database,
  today,
) {
  if (
    !tableExists(
      database,
      "installment_payments",
    )
  ) {
    return 0;
  }

  const row = database.prepare(`
    SELECT
      COALESCE(
        SUM(ip.amount),
        0
      ) AS value

    FROM installment_payments ip

    WHERE
      date(
        ip.created_at,
        'localtime'
      ) = ?
  `).get(today);

  return numberValue(row.value);
}

function getProductSummary(database) {
  if (!tableExists(database, "products")) {
    return {
      totalProducts: 0,
      lowStockItems: 0,
      outOfStock: 0,
      stockValue: 0,
      lowStockProducts: [],
    };
  }

  const columns =
    getColumns(database, "products");

  const nameColumn =
    firstExistingColumn(
      columns,
      [
        "name",
        "product_name",
      ],
    );

  const codeColumn =
    firstExistingColumn(
      columns,
      [
        "product_code",
        "code",
        "sku",
      ],
    );

  const stockColumn =
    firstExistingColumn(
      columns,
      [
        "stock_quantity",
        "stock",
        "quantity",
      ],
    );

  const lowStockColumn =
    firstExistingColumn(
      columns,
      [
        "low_stock_limit",
        "minimum_stock",
      ],
    );

  const purchaseColumn =
    firstExistingColumn(
      columns,
      [
        "purchase_price",
        "cost_price",
      ],
    );

  const activeFilter =
    columns.has("is_active")
      ? "WHERE is_active = 1"
      : "";

  if (!stockColumn) {
    const count =
      database.prepare(`
        SELECT COUNT(*) AS value
        FROM products
        ${activeFilter}
      `).get().value;

    return {
      totalProducts:
        numberValue(count),
      lowStockItems: 0,
      outOfStock: 0,
      stockValue: 0,
      lowStockProducts: [],
    };
  }

  const lowLimitExpression =
    lowStockColumn
      ? `COALESCE(
          ${lowStockColumn},
          3
        )`
      : "3";

  const summary = database.prepare(`
    SELECT
      COUNT(*) AS totalProducts,

      SUM(
        CASE
          WHEN
            COALESCE(
              ${stockColumn},
              0
            ) > 0

            AND COALESCE(
              ${stockColumn},
              0
            ) <= ${lowLimitExpression}

          THEN 1
          ELSE 0
        END
      ) AS lowStockItems,

      SUM(
        CASE
          WHEN
            COALESCE(
              ${stockColumn},
              0
            ) <= 0

          THEN 1
          ELSE 0
        END
      ) AS outOfStock,

      ${
        purchaseColumn
          ? `COALESCE(
              SUM(
                COALESCE(
                  ${stockColumn},
                  0
                )
                *
                COALESCE(
                  ${purchaseColumn},
                  0
                )
              ),
              0
            )`
          : "0"
      } AS stockValue

    FROM products

    ${activeFilter}
  `).get();

  const wherePrefix =
    activeFilter
      ? `${activeFilter} AND`
      : "WHERE";

  const lowStockProducts =
    database.prepare(`
      SELECT
        id,

        ${
          nameColumn
            ? nameColumn
            : "'Product'"
        } AS name,

        ${
          codeColumn
            ? codeColumn
            : "''"
        } AS productCode,

        COALESCE(
          ${stockColumn},
          0
        ) AS stockQuantity,

        ${lowLimitExpression}
          AS lowStockLimit

      FROM products

      ${wherePrefix}
        COALESCE(
          ${stockColumn},
          0
        ) > 0

        AND COALESCE(
          ${stockColumn},
          0
        ) <= ${lowLimitExpression}

      ORDER BY
        COALESCE(
          ${stockColumn},
          0
        ) ASC,
        id DESC

      LIMIT 10
    `).all();

  return {
    totalProducts:
      numberValue(
        summary.totalProducts,
      ),

    lowStockItems:
      numberValue(
        summary.lowStockItems,
      ),

    outOfStock:
      numberValue(
        summary.outOfStock,
      ),

    stockValue:
      numberValue(
        summary.stockValue,
      ),

    lowStockProducts,
  };
}

function getInstallmentCustomers(database, today) {
  if (
    !tableExists(
      database,
      "installment_accounts",
    ) ||
    !tableExists(
      database,
      "installment_schedule",
    )
  ) {
    return [];
  }

  const accountColumns =
    getColumns(
      database,
      "installment_accounts",
    );

  const scheduleColumns =
    getColumns(
      database,
      "installment_schedule",
    );

  const customerIdColumn =
    firstExistingColumn(
      accountColumns,
      ["customer_id"],
    );

  const accountNumberColumn =
    firstExistingColumn(
      accountColumns,
      [
        "account_number",
        "installment_number",
      ],
    );

  const hasCustomers =
    tableExists(database, "customers") &&
    customerIdColumn;

  const customerColumns =
    hasCustomers
      ? getColumns(
          database,
          "customers",
        )
      : new Set();

  const customerNameColumn =
    firstExistingColumn(
      customerColumns,
      [
        "full_name",
        "name",
        "customer_name",
      ],
    );

  const customerPhoneColumn =
    firstExistingColumn(
      customerColumns,
      [
        "phone",
        "mobile",
        "contact_number",
      ],
    );

  const hasSaleItems =
    tableExists(database, "sale_items") &&
    accountColumns.has("sale_id");

  const saleItemColumns =
    hasSaleItems
      ? getColumns(
          database,
          "sale_items",
        )
      : new Set();

  const productNameColumn =
    firstExistingColumn(
      saleItemColumns,
      [
        "product_name_snapshot",
        "product_name",
        "name",
      ],
    );

  const customerJoin =
    hasCustomers
      ? `
        LEFT JOIN customers c
          ON c.id =
            a.${customerIdColumn}
      `
      : "";

  const customerNameExpression =
    hasCustomers &&
    customerNameColumn
      ? `COALESCE(
          c.${customerNameColumn},
          'Customer'
        )`
      : "'Customer'";

  const customerPhoneExpression =
    hasCustomers &&
    customerPhoneColumn
      ? `COALESCE(
          c.${customerPhoneColumn},
          ''
        )`
      : "''";

  const productExpression =
    hasSaleItems &&
    productNameColumn
      ? `COALESCE(
          (
            SELECT GROUP_CONCAT(
              DISTINCT
              si.${productNameColumn}
            )
            FROM sale_items si
            WHERE si.sale_id =
              a.sale_id
          ),
          'Installment Product'
        )`
      : "'Installment Product'";

  const accountNumberExpression =
    accountNumberColumn
      ? `COALESCE(
          a.${accountNumberColumn},
          'Account ' || a.id
        )`
      : `'Account ' || a.id`;

  const paidAmountExpression =
    scheduleColumns.has("paid_amount")
      ? "COALESCE(s.paid_amount, 0)"
      : "0";

  const rows = database.prepare(`
    SELECT
      a.id AS accountId,

      ${accountNumberExpression}
        AS accountNumber,

      ${customerNameExpression}
        AS customerName,

      ${customerPhoneExpression}
        AS customerPhone,

      ${productExpression}
        AS productName,

      COUNT(s.id)
        AS totalInstallments,

      SUM(
        CASE
          WHEN ${paidAmountExpression}
            >= COALESCE(s.amount, 0)
          THEN 1
          ELSE 0
        END
      ) AS paidInstallments,

      MIN(
        CASE
          WHEN ${paidAmountExpression}
            < COALESCE(s.amount, 0)
          THEN s.installment_number
          ELSE NULL
        END
      ) AS nextInstallmentNumber,

      MAX(
        CASE
          WHEN ${paidAmountExpression}
            >= COALESCE(s.amount, 0)
          THEN s.installment_number
          ELSE NULL
        END
      ) AS lastPaidInstallmentNumber,

      MIN(
        CASE
          WHEN ${paidAmountExpression}
            < COALESCE(s.amount, 0)
          THEN s.due_date
          ELSE NULL
        END
      ) AS nextPaymentDate,

      COALESCE(
        (
          SELECT
            MAX(
              0,
              COALESCE(next_schedule.amount, 0)
              -
              COALESCE(
                next_schedule.paid_amount,
                0
              )
            )

          FROM installment_schedule
            next_schedule

          WHERE
            next_schedule.account_id =
              a.id

            AND COALESCE(
              next_schedule.paid_amount,
              0
            )
            <
            COALESCE(
              next_schedule.amount,
              0
            )

          ORDER BY
            date(
              next_schedule.due_date
            ) ASC,
            next_schedule.id ASC

          LIMIT 1
        ),
        0
      ) AS nextPaymentAmount,

      SUM(
        CASE
          WHEN
            date(s.due_date)
              < date(?)

            AND ${paidAmountExpression}
              < COALESCE(s.amount, 0)

          THEN 1
          ELSE 0
        END
      ) AS lateInstallments,

      SUM(
        CASE
          WHEN
            date(s.due_date)
              = date(?)

            AND ${paidAmountExpression}
              < COALESCE(s.amount, 0)

          THEN 1
          ELSE 0
        END
      ) AS dueTodayCount

    FROM installment_accounts a

    INNER JOIN installment_schedule s
      ON s.account_id = a.id

    ${customerJoin}

    GROUP BY a.id

    ORDER BY
      CASE
        WHEN SUM(
          CASE
            WHEN
              date(s.due_date)
                < date(?)

              AND ${paidAmountExpression}
                < COALESCE(s.amount, 0)

            THEN 1
            ELSE 0
          END
        ) > 0
        THEN 1

        WHEN SUM(
          CASE
            WHEN
              date(s.due_date)
                = date(?)

              AND ${paidAmountExpression}
                < COALESCE(s.amount, 0)

            THEN 1
            ELSE 0
          END
        ) > 0
        THEN 2

        WHEN SUM(
          CASE
            WHEN ${paidAmountExpression}
              >= COALESCE(s.amount, 0)
            THEN 1
            ELSE 0
          END
        ) = COUNT(s.id)
        THEN 4

        ELSE 3
      END,

      MIN(
        CASE
          WHEN ${paidAmountExpression}
            < COALESCE(s.amount, 0)
          THEN s.due_date
          ELSE NULL
        END
      ) ASC,

      a.id DESC
  `).all(
    today,
    today,
    today,
    today,
  );

  return rows.map((row) => {
    const totalInstallments =
      numberValue(
        row.totalInstallments,
      );

    const paidInstallments =
      numberValue(
        row.paidInstallments,
      );

    const lateInstallments =
      numberValue(
        row.lateInstallments,
      );

    const dueTodayCount =
      numberValue(
        row.dueTodayCount,
      );

    let paymentStatus =
      "upcoming";

    let paymentStatusLabel =
      "Upcoming";

    if (
      totalInstallments > 0 &&
      paidInstallments >=
        totalInstallments
    ) {
      paymentStatus =
        "completed";

      paymentStatusLabel =
        "Completed";
    } else if (
      lateInstallments > 0
    ) {
      paymentStatus =
        "late";

      paymentStatusLabel =
        "Payment Late";
    } else if (
      dueTodayCount > 0
    ) {
      paymentStatus =
        "due";

      paymentStatusLabel =
        "Due Today";
    }

    return {
      accountId:
        numberValue(
          row.accountId,
        ),

      accountNumber:
        row.accountNumber,

      customerName:
        row.customerName,

      customerPhone:
        row.customerPhone,

      productName:
        row.productName,

      totalInstallments,

      paidInstallments,

      nextInstallmentNumber:
        numberValue(
          row.nextInstallmentNumber,
        ),

      lastPaidInstallmentNumber:
        numberValue(
          row.lastPaidInstallmentNumber,
        ),

      nextPaymentDate:
        row.nextPaymentDate,

      nextPaymentAmount:
        numberValue(
          row.nextPaymentAmount,
        ),

      paymentStatus,

      paymentStatusLabel,
    };
  });
}

function getTodayBillSummary(database, today) {
  let directBillsToday = 0;
  let newInstallmentBillsToday = 0;

  if (tableExists(database, "sales")) {
    const salesColumns =
      getColumns(database, "sales");

    const saleDateColumn =
      firstExistingColumn(
        salesColumns,
        [
          "created_at",
          "sale_date",
          "date",
        ],
      );

    const saleTypeColumn =
      firstExistingColumn(
        salesColumns,
        [
          "sale_type",
          "type",
        ],
      );

    const saleDateFilter =
      saleDateColumn
        ? `date(
            s.${saleDateColumn},
            'localtime'
          ) = ?`
        : "1 = 1";

    const directTypeFilter =
      saleTypeColumn
        ? `AND lower(
            COALESCE(
              s.${saleTypeColumn},
              'cash'
            )
          ) <> 'installment'`
        : "";

    const saleStatusFilter =
      salesColumns.has("status")
        ? `AND COALESCE(
            s.status,
            'completed'
          ) NOT IN (
            'cancelled',
            'void',
            'returned',
            'partially_returned'
          )`
        : "";

    const row = database.prepare(`
      SELECT
        COUNT(*) AS value

      FROM sales s

      WHERE
        ${saleDateFilter}
        ${directTypeFilter}
        ${saleStatusFilter}
    `).get(
      ...(saleDateColumn
        ? [today]
        : []),
    );

    directBillsToday =
      numberValue(row?.value);
  }

  if (
    tableExists(
      database,
      "installment_accounts",
    )
  ) {
    const accountColumns =
      getColumns(
        database,
        "installment_accounts",
      );

    const accountDateColumn =
      firstExistingColumn(
        accountColumns,
        [
          "created_at",
          "account_date",
          "date",
        ],
      );

    const accountDateFilter =
      accountDateColumn
        ? `date(
            a.${accountDateColumn},
            'localtime'
          ) = ?`
        : "1 = 1";

    const accountStatusFilter =
      accountColumns.has("status")
        ? `AND COALESCE(
            a.status,
            'active'
          ) <> 'cancelled'`
        : "";

    const row = database.prepare(`
      SELECT
        COUNT(*) AS value

      FROM installment_accounts a

      WHERE
        ${accountDateFilter}
        ${accountStatusFilter}
    `).get(
      ...(accountDateColumn
        ? [today]
        : []),
    );

    newInstallmentBillsToday =
      numberValue(row?.value);
  } else if (
    tableExists(database, "sales")
  ) {
    const salesColumns =
      getColumns(database, "sales");

    const saleDateColumn =
      firstExistingColumn(
        salesColumns,
        [
          "created_at",
          "sale_date",
          "date",
        ],
      );

    const saleTypeColumn =
      firstExistingColumn(
        salesColumns,
        [
          "sale_type",
          "type",
        ],
      );

    if (saleTypeColumn) {
      const saleDateFilter =
        saleDateColumn
          ? `date(
              s.${saleDateColumn},
              'localtime'
            ) = ?`
          : "1 = 1";

      const saleStatusFilter =
        salesColumns.has("status")
          ? `AND COALESCE(
              s.status,
              'completed'
            ) NOT IN (
              'cancelled',
              'void'
            )`
          : "";

      const row = database.prepare(`
        SELECT
          COUNT(*) AS value

        FROM sales s

        WHERE
          ${saleDateFilter}

          AND lower(
            COALESCE(
              s.${saleTypeColumn},
              'cash'
            )
          ) = 'installment'

          ${saleStatusFilter}
      `).get(
        ...(saleDateColumn
          ? [today]
          : []),
      );

      newInstallmentBillsToday =
        numberValue(row?.value);
    }
  }

  return {
    directBillsToday,
    newInstallmentBillsToday,

    totalBillsToday:
      directBillsToday
      +
      newInstallmentBillsToday,
  };
}

function getOverview() {
  const database =
    initializeDatabase();

  const today =
    localDateString();

  const sales =
    getSalesSummary(
      database,
      today,
    );

  const returns =
    getReturnsSummary(
      database,
      today,
    );

  const expensesToday =
    getExpensesToday(
      database,
      today,
    );

  const installmentReceiptsToday =
    getInstallmentReceiptsToday(
      database,
      today,
    );

  const billSummary =
    getTodayBillSummary(
      database,
      today,
    );

  const products =
    getProductSummary(database);

  const installmentCustomers =
    getInstallmentCustomers(
      database,
      today,
    );

  const cashIn =
    sales.moneyReceivedToday
    +
    installmentReceiptsToday;

  const cashOut =
    returns.refundCashToday
    +
    expensesToday;

  const netCash =
    cashIn - cashOut;

  return {
    generatedAt:
      new Date().toISOString(),

    today,

    cards: {
      salesToday:
        sales.salesToday -
        returns.directReturnValueToday,

      profitToday:
        sales.profitToday -
        returns.directReturnedProfitToday,

      netCash,

      stockValue:
        products.stockValue,
    },

    stats: {
      billsToday:
        billSummary.totalBillsToday,

      directBillsToday:
        billSummary.directBillsToday,

      newInstallmentBillsToday:
        billSummary.newInstallmentBillsToday,

      totalProducts:
        products.totalProducts,

      lowStockItems:
        products.lowStockItems,

      returnsToday:
        returns.returnsToday,

      outOfStock:
        products.outOfStock,
    },

    cashFlow: {
      salesReceived:
        sales.moneyReceivedToday,

      installmentReceipts:
        installmentReceiptsToday,

      installmentPayments:
        installmentReceiptsToday,

      cashIn,

      refunds:
        returns.refundCashToday,

      expenses:
        expensesToday,

      cashOut,

      netCash,
    },

    installmentCustomers,

    lowStockProducts:
      products.lowStockProducts,
  };
}

module.exports = {
  getOverview,
};
