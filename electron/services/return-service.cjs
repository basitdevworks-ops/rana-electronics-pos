const {
  initializeDatabase,
} = require("../database/database.cjs");

const {
  getSession,
} = require("./auth-service.cjs");

const {
  getSale,
} = require("./sales-service.cjs");

function cleanText(value) {
  return typeof value === "string"
    ? value.trim()
    : "";
}

function positiveInteger(value, fieldName) {
  const number = Number(value);

  if (!Number.isInteger(number) || number <= 0) {
    throw new Error(
      `${fieldName} must be a whole number greater than zero.`,
    );
  }

  return number;
}


function nonNegativeNumber(value, fieldName) {
  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    throw new Error(
      `${fieldName} must be zero or greater.`,
    );
  }

  return number;
}

function ensureExchangeCreditSchema(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS exchange_credits (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      return_id INTEGER NOT NULL UNIQUE,
      credit_number TEXT NOT NULL UNIQUE COLLATE NOCASE,
      customer_id INTEGER,
      original_amount REAL NOT NULL DEFAULT 0
        CHECK (original_amount >= 0),
      remaining_amount REAL NOT NULL DEFAULT 0
        CHECK (remaining_amount >= 0),
      status TEXT NOT NULL DEFAULT 'available'
        CHECK (
          status IN (
            'available',
            'partially_used',
            'used',
            'cancelled'
          )
        ),
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

      FOREIGN KEY (return_id)
        REFERENCES returns(id)
        ON UPDATE CASCADE
        ON DELETE CASCADE,

      FOREIGN KEY (customer_id)
        REFERENCES customers(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL,

      FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS exchange_credit_usage (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      credit_id INTEGER NOT NULL,
      sale_id INTEGER NOT NULL,
      amount REAL NOT NULL
        CHECK (amount > 0),
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

      FOREIGN KEY (credit_id)
        REFERENCES exchange_credits(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

      FOREIGN KEY (sale_id)
        REFERENCES sales(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

      FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_exchange_credits_status
      ON exchange_credits(status);

    CREATE INDEX IF NOT EXISTS idx_exchange_credits_customer
      ON exchange_credits(customer_id);

    CREATE INDEX IF NOT EXISTS idx_exchange_credit_usage_credit
      ON exchange_credit_usage(credit_id);

    CREATE INDEX IF NOT EXISTS idx_exchange_credit_usage_sale
      ON exchange_credit_usage(sale_id);
  `);

  database.prepare(`
    INSERT OR IGNORE INTO exchange_credits (
      return_id,
      credit_number,
      customer_id,
      original_amount,
      remaining_amount,
      status,
      created_by,
      created_at,
      updated_at
    )
    SELECT
      r.id,
      'EXC-' || r.return_number,
      r.customer_id,
      r.exchange_credit,
      r.exchange_credit,
      CASE
        WHEN r.status = 'cancelled'
        THEN 'cancelled'
        ELSE 'available'
      END,
      r.created_by,
      r.created_at,
      r.updated_at
    FROM returns r
    WHERE
      r.return_type = 'exchange'
      AND r.exchange_credit > 0
  `).run();
}

function generateInvoiceNumber(database) {
  const dateKey = getLocalDateKey();
  const prefix = `RE-${dateKey}-`;

  const existing = database.prepare(`
    SELECT invoice_number AS invoiceNumber
    FROM sales
    WHERE invoice_number LIKE ?
    ORDER BY id DESC
    LIMIT 1
  `).get(`${prefix}%`);

  const currentSequence = existing
    ? Number(
        existing.invoiceNumber.slice(
          prefix.length,
        ),
      ) || 0
    : 0;

  let sequence = currentSequence + 1;

  while (sequence < 10000) {
    const invoiceNumber =
      `${prefix}${String(sequence).padStart(4, "0")}`;

    const duplicate = database.prepare(`
      SELECT id
      FROM sales
      WHERE invoice_number = ?
      LIMIT 1
    `).get(invoiceNumber);

    if (!duplicate) {
      return invoiceNumber;
    }

    sequence += 1;
  }

  throw new Error(
    "Unable to generate invoice number.",
  );
}

function getCurrentUserId() {
  const session = getSession();
  return session?.user?.id ?? null;
}

function getLocalDateKey() {
  const now = new Date();

  const year = String(now.getFullYear());
  const month = String(
    now.getMonth() + 1,
  ).padStart(2, "0");
  const day = String(
    now.getDate(),
  ).padStart(2, "0");

  return `${year}${month}${day}`;
}

function generateReturnNumber(database) {
  const dateKey = getLocalDateKey();
  const prefix = `RET-${dateKey}-`;

  const existing = database
    .prepare(`
      SELECT return_number AS returnNumber
      FROM returns
      WHERE return_number LIKE ?
      ORDER BY id DESC
      LIMIT 1
    `)
    .get(`${prefix}%`);

  const currentSequence = existing
    ? Number(
        existing.returnNumber.slice(
          prefix.length,
        ),
      ) || 0
    : 0;

  let sequence = currentSequence + 1;

  while (sequence < 10000) {
    const returnNumber =
      `${prefix}${String(sequence).padStart(4, "0")}`;

    const duplicate = database
      .prepare(`
        SELECT id
        FROM returns
        WHERE return_number = ?
        LIMIT 1
      `)
      .get(returnNumber);

    if (!duplicate) {
      return returnNumber;
    }

    sequence += 1;
  }

  throw new Error(
    "Unable to generate return number.",
  );
}

function getSaleForReturn(criteria = {}) {
  const database = initializeDatabase();
  ensureExchangeCreditSchema(database);

  let saleId = Number(criteria.saleId);

  if (
    !Number.isInteger(saleId) ||
    saleId <= 0
  ) {
    const invoiceNumber =
      cleanText(criteria.invoiceNumber);

    if (!invoiceNumber) {
      throw new Error(
        "Enter a valid invoice number.",
      );
    }

    const sale = database
      .prepare(`
        SELECT id
        FROM sales
        WHERE invoice_number = ?
        LIMIT 1
      `)
      .get(invoiceNumber);

    if (!sale) {
      throw new Error(
        "Invoice was not found.",
      );
    }

    saleId = sale.id;
  }

  const details = getSale(saleId);

  const returnableItems =
    details.rawItems.map((item) => ({
      ...item,
      availableToReturn:
        item.quantity -
        item.returnedQuantity,
    }));

  return {
    ...details,
    returnableItems,
  };
}

function createReturn(payload = {}) {
  const database = initializeDatabase();
  ensureExchangeCreditSchema(database);
  const saleId = Number(payload.saleId);
  const returnType = cleanText(
    payload.returnType,
  );

  const refundMethod = cleanText(
    payload.refundMethod,
  );

  const notes =
    cleanText(payload.notes) || null;

  if (
    !Number.isInteger(saleId) ||
    saleId <= 0
  ) {
    throw new Error(
      "Select a valid invoice.",
    );
  }

  if (
    !["refund", "exchange"].includes(
      returnType,
    )
  ) {
    throw new Error(
      "Select refund or exchange.",
    );
  }

  const validRefundMethods = new Set([
    "cash",
    "easypaisa",
    "jazzcash",
    "bank_transfer",
    "store_credit",
  ]);

  if (
    !validRefundMethods.has(
      refundMethod,
    )
  ) {
    throw new Error(
      "Select a valid refund method.",
    );
  }

  if (
    !Array.isArray(payload.items) ||
    payload.items.length === 0
  ) {
    throw new Error(
      "Select at least one item to return.",
    );
  }

  const transaction = database.transaction(() => {
    const sale = database
      .prepare(`
        SELECT
          id,
          invoice_number AS invoiceNumber,
          customer_id AS customerId,
          subtotal,
          discount,
          status
        FROM sales
        WHERE id = ?
        LIMIT 1
      `)
      .get(saleId);

    if (!sale) {
      throw new Error(
        "Sale was not found.",
      );
    }

    if (
      ["cancelled", "returned"].includes(
        sale.status,
      )
    ) {
      throw new Error(
        "This sale cannot be returned again.",
      );
    }

    const discountRate =
      Number(sale.subtotal || 0) > 0
        ? Number(sale.discount || 0) /
          Number(sale.subtotal || 0)
        : 0;

    const preparedItems = [];
    let returnTotal = 0;

    for (const inputItem of payload.items) {
      const saleItemId = Number(
        inputItem.saleItemId,
      );

      if (
        !Number.isInteger(saleItemId) ||
        saleItemId <= 0
      ) {
        throw new Error(
          "A selected return item is invalid.",
        );
      }

      const quantity = positiveInteger(
        inputItem.quantity,
        "Return quantity",
      );

      const condition = cleanText(
        inputItem.condition,
      );

      if (
        ![
          "restock",
          "damaged",
          "warranty",
        ].includes(condition)
      ) {
        throw new Error(
          "Select a valid return condition.",
        );
      }

      const saleItem = database
        .prepare(`
          SELECT
            si.id,
            si.sale_id AS saleId,
            si.product_id AS productId,
            si.product_name_snapshot
              AS productName,
            si.product_code_snapshot
              AS productCode,
            si.serial_id AS serialId,
            si.serial_number_snapshot
              AS serialNumber,
            si.quantity,
            si.unit_price AS unitPrice,
            si.returned_quantity
              AS returnedQuantity,

            p.stock_quantity
              AS currentStock,
            p.track_serials
              AS trackSerials

          FROM sale_items si

          INNER JOIN products p
            ON p.id = si.product_id

          WHERE si.id = ?
            AND si.sale_id = ?
          LIMIT 1
        `)
        .get(
          saleItemId,
          saleId,
        );

      if (!saleItem) {
        throw new Error(
          "A selected sale item was not found.",
        );
      }

      const available =
        saleItem.quantity -
        saleItem.returnedQuantity;

      if (quantity > available) {
        throw new Error(
          `${saleItem.productName} has only ${available} unit(s) available to return.`,
        );
      }

      if (
        saleItem.trackSerials === 1 &&
        quantity !== 1
      ) {
        throw new Error(
          "Serial-tracked return quantity must be one.",
        );
      }

      const grossTotal =
        Number(saleItem.unitPrice) *
        quantity;

      const netTotal =
        Math.max(
          0,
          grossTotal -
            grossTotal * discountRate,
        );

      returnTotal += netTotal;

      preparedItems.push({
        ...saleItem,
        quantity,
        condition,
        netTotal,
      });
    }

    const returnNumber =
      generateReturnNumber(database);

    const refundAmount =
      returnType === "refund"
        ? returnTotal
        : 0;

    const exchangeCredit =
      returnType === "exchange"
        ? returnTotal
        : 0;

    const returnResult = database
      .prepare(`
        INSERT INTO returns (
          return_number,
          sale_id,
          customer_id,
          return_type,
          return_total,
          refund_amount,
          exchange_credit,
          refund_method,
          status,
          notes,
          created_by
        )
        VALUES (
          ?,
          ?,
          ?,
          ?,
          ?,
          ?,
          ?,
          ?,
          'completed',
          ?,
          ?
        )
      `)
      .run(
        returnNumber,
        saleId,
        sale.customerId,
        returnType,
        returnTotal,
        refundAmount,
        exchangeCredit,
        returnType === "exchange"
          ? "store_credit"
          : refundMethod,
        notes,
        getCurrentUserId(),
      );

    const returnId = Number(
      returnResult.lastInsertRowid,
    );


    let exchangeCreditId = null;

    if (
      returnType === "exchange" &&
      exchangeCredit > 0
    ) {
      const creditResult = database.prepare(`
        INSERT INTO exchange_credits (
          return_id,
          credit_number,
          customer_id,
          original_amount,
          remaining_amount,
          status,
          created_by
        )
        VALUES (?, ?, ?, ?, ?, 'available', ?)
      `).run(
        returnId,
        `EXC-${returnNumber}`,
        sale.customerId,
        exchangeCredit,
        exchangeCredit,
        getCurrentUserId(),
      );

      exchangeCreditId = Number(
        creditResult.lastInsertRowid,
      );
    }

    const insertReturnItem =
      database.prepare(`
        INSERT INTO return_items (
          return_id,
          sale_item_id,
          product_id,
          product_name_snapshot,
          product_code_snapshot,
          serial_id,
          serial_number_snapshot,
          quantity,
          unit_price,
          total,
          item_condition
        )
        VALUES (
          ?,
          ?,
          ?,
          ?,
          ?,
          ?,
          ?,
          ?,
          ?,
          ?,
          ?
        )
      `);

    const updateSaleItem =
      database.prepare(`
        UPDATE sale_items
        SET
          returned_quantity =
            returned_quantity + ?
        WHERE id = ?
      `);

    const getCurrentProductStock =
      database.prepare(`
        SELECT
          stock_quantity AS currentStock
        FROM products
        WHERE id = ?
        LIMIT 1
      `);

    const updateProductStock =
      database.prepare(`
        UPDATE products
        SET
          stock_quantity =
            stock_quantity + ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `);

    const insertMovement =
      database.prepare(`
        INSERT INTO stock_movements (
          product_id,
          movement_type,
          quantity,
          previous_stock,
          new_stock,
          reference_type,
          reference_id,
          notes,
          created_by
        )
        VALUES (
          ?,
          ?,
          ?,
          ?,
          ?,
          'return',
          ?,
          ?,
          ?
        )
      `);

    const updateSerialStatus =
      database.prepare(`
        UPDATE product_serials
        SET
          status = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `);

    for (const item of preparedItems) {
      insertReturnItem.run(
        returnId,
        item.id,
        item.productId,
        item.productName,
        item.productCode,
        item.serialId,
        item.serialNumber,
        item.quantity,
        item.unitPrice,
        item.netTotal,
        item.condition,
      );

      updateSaleItem.run(
        item.quantity,
        item.id,
      );

      const currentProduct =
        getCurrentProductStock.get(
          item.productId,
        );

      const previousStock =
        Number(
          currentProduct?.currentStock ||
          0,
        );

      let newStock =
        previousStock;

      if (item.condition === "restock") {
        newStock =
          previousStock +
          item.quantity;

        updateProductStock.run(
          item.quantity,
          item.productId,
        );
      }

      const movementType =
        item.condition === "restock"
          ? "return"
          : item.condition;

      const stockNote =
        item.condition === "restock"
          ? `Returned to stock from ${returnNumber} against ${sale.invoiceNumber}`
          : `${item.condition === "damaged" ? "Damaged return" : "Warranty return"} from ${returnNumber} against ${sale.invoiceNumber}. Not added to available stock.`;

      insertMovement.run(
        item.productId,
        movementType,
        item.quantity,
        previousStock,
        newStock,
        returnId,
        stockNote,
        getCurrentUserId(),
      );

      if (item.serialId) {
        const serialStatus =
          item.condition === "restock"
            ? "available"
            : item.condition;

        updateSerialStatus.run(
          serialStatus,
          item.serialId,
        );
      }
    }

    const remaining = database
      .prepare(`
        SELECT
          COALESCE(
            SUM(
              quantity -
              returned_quantity
            ),
            0
          ) AS remainingQuantity
        FROM sale_items
        WHERE sale_id = ?
      `)
      .get(saleId);

    database
      .prepare(`
        UPDATE sales
        SET
          status = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `)
      .run(
        remaining.remainingQuantity === 0
          ? "returned"
          : "partially_returned",
        saleId,
      );

    return {
      returnId,
      returnNumber,
      returnTotal,
      refundAmount,
      exchangeCredit,
      exchangeCreditId,
    };
  });

  return {
    success: true,
    ...transaction(),
    message:
      returnType === "exchange"
        ? "Exchange credit created successfully."
        : "Return completed successfully.",
  };
}


function listExchangeCredits(filters = {}) {
  const database = initializeDatabase();
  ensureExchangeCreditSchema(database);

  const search = cleanText(filters.search);
  const conditions = [
    "ec.remaining_amount > 0",
    "ec.status IN ('available', 'partially_used')",
  ];
  const parameters = {};

  if (search) {
    conditions.push(`
      (
        ec.credit_number LIKE @search
        OR r.return_number LIKE @search
        OR s.invoice_number LIKE @search
        OR s.customer_name_snapshot LIKE @search
        OR s.customer_phone_snapshot LIKE @search
      )
    `);
    parameters.search = `%${search}%`;
  }

  return database.prepare(`
    SELECT
      ec.id,
      ec.credit_number AS creditNumber,
      ec.original_amount AS originalAmount,
      ec.remaining_amount AS remainingAmount,
      ec.status,
      ec.created_at AS createdAt,

      r.id AS returnId,
      r.return_number AS returnNumber,

      s.id AS originalSaleId,
      s.invoice_number AS invoiceNumber,
      s.customer_name_snapshot AS customerName,
      s.customer_phone_snapshot AS customerPhone

    FROM exchange_credits ec

    INNER JOIN returns r
      ON r.id = ec.return_id

    INNER JOIN sales s
      ON s.id = r.sale_id

    WHERE ${conditions.join(" AND ")}

    ORDER BY ec.id DESC
    LIMIT 200
  `).all(parameters);
}

function createExchangeSale(payload = {}) {
  const database = initializeDatabase();
  ensureExchangeCreditSchema(database);

  const creditId = Number(payload.creditId);

  if (
    !Number.isInteger(creditId) ||
    creditId <= 0
  ) {
    throw new Error(
      "Select a valid exchange credit.",
    );
  }

  if (
    !Array.isArray(payload.items) ||
    payload.items.length === 0
  ) {
    throw new Error(
      "Add at least one replacement product.",
    );
  }

  const paymentMethod =
    cleanText(payload.paymentMethod) ||
    "cash";

  const validPaymentMethods = new Set([
    "cash",
    "easypaisa",
    "jazzcash",
    "bank_transfer",
  ]);

  if (!validPaymentMethods.has(paymentMethod)) {
    throw new Error(
      "Select a valid payment method.",
    );
  }

  const discount = nonNegativeNumber(
    payload.discount || 0,
    "Discount",
  );

  const amountReceived = nonNegativeNumber(
    payload.amountReceived || 0,
    "Amount received",
  );

  const referenceNumber =
    cleanText(payload.referenceNumber) ||
    null;

  const notes =
    cleanText(payload.notes) ||
    null;

  const settleDifference =
    payload.settleDifference === true;

  const transaction = database.transaction(() => {
    const credit = database.prepare(`
      SELECT
        ec.id,
        ec.credit_number AS creditNumber,
        ec.original_amount AS originalAmount,
        ec.remaining_amount AS remainingAmount,
        ec.return_id AS returnId,
        ec.status,
        ec.customer_id AS customerId,

        r.return_number AS returnNumber,

        s.customer_name_snapshot AS customerName,
        s.customer_phone_snapshot AS customerPhone

      FROM exchange_credits ec

      INNER JOIN returns r
        ON r.id = ec.return_id

      INNER JOIN sales s
        ON s.id = r.sale_id

      WHERE ec.id = ?
      LIMIT 1
    `).get(creditId);

    if (!credit) {
      throw new Error(
        "Exchange credit was not found.",
      );
    }

    if (
      ![
        "available",
        "partially_used",
      ].includes(credit.status) ||
      Number(credit.remainingAmount || 0) <= 0
    ) {
      throw new Error(
        "This exchange credit has already been used.",
      );
    }

    const invoiceNumber =
      generateInvoiceNumber(database);

    let subtotal = 0;
    const preparedItems = [];

    for (const inputItem of payload.items) {
      const productId = Number(
        inputItem.productId,
      );

      if (
        !Number.isInteger(productId) ||
        productId <= 0
      ) {
        throw new Error(
          "A replacement product is invalid.",
        );
      }

      const quantity = positiveInteger(
        inputItem.quantity,
        "Quantity",
      );

      const product = database.prepare(`
        SELECT
          id,
          product_code AS productCode,
          name,
          purchase_price AS purchasePrice,
          cash_sale_price AS cashSalePrice,
          stock_quantity AS stockQuantity,
          track_serials AS trackSerials,
          is_active AS isActive
        FROM products
        WHERE id = ?
        LIMIT 1
      `).get(productId);

      if (!product || product.isActive !== 1) {
        throw new Error(
          "One of the replacement products is unavailable.",
        );
      }

      if (product.stockQuantity < quantity) {
        throw new Error(
          `${product.name} has only ${product.stockQuantity} unit(s) available.`,
        );
      }

      const serialNumbers = Array.isArray(
        inputItem.serialNumbers,
      )
        ? inputItem.serialNumbers
            .map((value) => cleanText(value))
            .filter(Boolean)
        : [];

      if (
        product.trackSerials === 1 &&
        serialNumbers.length !== quantity
      ) {
        throw new Error(
          `Select ${quantity} serial/IMEI value(s) for ${product.name}.`,
        );
      }

      const uniqueSerials = new Set(
        serialNumbers.map((value) =>
          value.toLowerCase(),
        ),
      );

      if (
        uniqueSerials.size !==
        serialNumbers.length
      ) {
        throw new Error(
          `Duplicate serial/IMEI selected for ${product.name}.`,
        );
      }

      const unitPrice = nonNegativeNumber(
        inputItem.unitPrice ??
          product.cashSalePrice,
        "Unit price",
      );

      const itemTotal =
        unitPrice * quantity;

      subtotal += itemTotal;

      preparedItems.push({
        product,
        quantity,
        unitPrice,
        itemTotal,
        serialNumbers,
      });
    }

    if (discount > subtotal) {
      throw new Error(
        "Discount cannot exceed subtotal.",
      );
    }

    const grandTotal =
      subtotal - discount;

    const availableCredit =
      Number(credit.remainingAmount || 0);

    const creditApplied =
      settleDifference
        ? availableCredit
        : Math.min(
            availableCredit,
            grandTotal,
          );

    if (creditApplied <= 0) {
      throw new Error(
        "This exchange has no return value available.",
      );
    }

    const cashDifference =
      grandTotal - creditApplied;

    const amountToPay = Math.max(
      0,
      cashDifference,
    );

    const refundDue = Math.max(
      0,
      -cashDifference,
    );

    if (
      paymentMethod === "cash" &&
      amountReceived < amountToPay
    ) {
      throw new Error(
        `Collect PKR ${amountToPay.toLocaleString("en-PK")} before completing the exchange bill.`,
      );
    }

    const tenderReceived =
      amountToPay <= 0
        ? 0
        : paymentMethod === "cash"
          ? amountReceived
          : amountToPay;

    const changeDue =
      paymentMethod === "cash"
        ? Math.max(
            0,
            tenderReceived - amountToPay,
          )
        : 0;

    const salePaymentMethod =
      creditApplied > 0
        ? "mixed"
        : paymentMethod;

    const exchangeNote = [
      `Exchange ${credit.returnNumber}.`,
      `Returned value: PKR ${creditApplied.toLocaleString("en-PK")}.`,
      amountToPay > 0
        ? `Customer paid difference: PKR ${amountToPay.toLocaleString("en-PK")}.`
        : refundDue > 0
          ? `Customer refund difference: PKR ${refundDue.toLocaleString("en-PK")}.`
          : "No cash difference.",
    ].join(" ");

    const finalNotes = [
      exchangeNote,
      notes,
    ].filter(Boolean).join(" ");

    const saleResult = database.prepare(`
      INSERT INTO sales (
        invoice_number,
        sale_type,
        customer_id,
        customer_name_snapshot,
        customer_phone_snapshot,
        subtotal,
        discount,
        grand_total,
        amount_received,
        change_due,
        balance_due,
        payment_method,
        status,
        notes,
        created_by
      )
      VALUES (
        ?,
        'cash',
        ?,
        ?,
        ?,
        ?,
        ?,
        ?,
        ?,
        ?,
        0,
        ?,
        'completed',
        ?,
        ?
      )
    `).run(
      invoiceNumber,
      credit.customerId,
      credit.customerName ||
        "Walk-in Customer",
      credit.customerPhone || null,
      subtotal,
      discount,
      grandTotal,
      tenderReceived,
      changeDue,
      salePaymentMethod,
      finalNotes,
      getCurrentUserId(),
    );

    const saleId = Number(
      saleResult.lastInsertRowid,
    );

    const insertSaleItem = database.prepare(`
      INSERT INTO sale_items (
        sale_id,
        product_id,
        product_name_snapshot,
        product_code_snapshot,
        serial_id,
        serial_number_snapshot,
        quantity,
        unit_price,
        purchase_price_snapshot,
        discount,
        total
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `);

    const updateProductStock = database.prepare(`
      UPDATE products
      SET
        stock_quantity = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);

    const insertMovement = database.prepare(`
      INSERT INTO stock_movements (
        product_id,
        movement_type,
        quantity,
        previous_stock,
        new_stock,
        reference_type,
        reference_id,
        notes,
        created_by
      )
      VALUES (
        ?,
        'sale',
        ?,
        ?,
        ?,
        'sale',
        ?,
        ?,
        ?
      )
    `);

    const findAvailableSerial = database.prepare(`
      SELECT
        id,
        serial_number AS serialNumber
      FROM product_serials
      WHERE
        product_id = ?
        AND serial_number = ?
        AND status = 'available'
      LIMIT 1
    `);

    const markSerialSold = database.prepare(`
      UPDATE product_serials
      SET
        status = 'sold',
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);

    for (const item of preparedItems) {
      const currentProduct = database.prepare(`
        SELECT stock_quantity AS stockQuantity
        FROM products
        WHERE id = ?
      `).get(item.product.id);

      const previousStock = Number(
        currentProduct.stockQuantity || 0,
      );

      const newStock =
        previousStock - item.quantity;

      if (newStock < 0) {
        throw new Error(
          `${item.product.name} does not have enough stock.`,
        );
      }

      if (item.product.trackSerials === 1) {
        for (const serialNumber of item.serialNumbers) {
          const serial = findAvailableSerial.get(
            item.product.id,
            serialNumber,
          );

          if (!serial) {
            throw new Error(
              `Serial/IMEI "${serialNumber}" is no longer available.`,
            );
          }

          insertSaleItem.run(
            saleId,
            item.product.id,
            item.product.name,
            item.product.productCode,
            serial.id,
            serial.serialNumber,
            1,
            item.unitPrice,
            item.product.purchasePrice,
            item.unitPrice,
          );

          markSerialSold.run(serial.id);
        }
      } else {
        insertSaleItem.run(
          saleId,
          item.product.id,
          item.product.name,
          item.product.productCode,
          null,
          null,
          item.quantity,
          item.unitPrice,
          item.product.purchasePrice,
          item.itemTotal,
        );
      }

      updateProductStock.run(
        newStock,
        item.product.id,
      );

      insertMovement.run(
        item.product.id,
        item.quantity,
        previousStock,
        newStock,
        saleId,
        `Exchange sale ${invoiceNumber} using ${credit.creditNumber}`,
        getCurrentUserId(),
      );
    }

    if (amountToPay > 0) {
      database.prepare(`
        INSERT INTO sale_payments (
          sale_id,
          amount,
          payment_method,
          reference_number,
          notes,
          received_by
        )
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        saleId,
        amountToPay,
        paymentMethod,
        referenceNumber,
        finalNotes,
        getCurrentUserId(),
      );
    }

    if (settleDifference && refundDue > 0) {
      database.prepare(`
        UPDATE returns
        SET
          refund_amount = refund_amount + ?,
          refund_method = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(
        refundDue,
        paymentMethod,
        credit.returnId,
      );
    }

    database.prepare(`
      INSERT INTO exchange_credit_usage (
        credit_id,
        sale_id,
        amount,
        created_by
      )
      VALUES (?, ?, ?, ?)
    `).run(
      credit.id,
      saleId,
      creditApplied,
      getCurrentUserId(),
    );

    const remainingCredit =
      settleDifference
        ? 0
        : Math.max(
            0,
            Number(credit.remainingAmount || 0) -
              creditApplied,
          );

    const nextStatus =
      remainingCredit <= 0
        ? "used"
        : "partially_used";

    database.prepare(`
      UPDATE exchange_credits
      SET
        remaining_amount = ?,
        status = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      remainingCredit,
      nextStatus,
      credit.id,
    );

    return {
      saleId,
      invoiceNumber,
      creditNumber:
        credit.creditNumber,
      returnNumber:
        credit.returnNumber,
      creditApplied,
      remainingCredit,
      amountToPay,
      refundDue,
      cashDifference,
    };
  });

  const result = transaction();
  const receipt = getSale(result.saleId);

  receipt.exchangeCredit = {
    creditNumber:
      result.creditNumber,
    returnNumber:
      result.returnNumber,
    appliedAmount:
      Math.min(
        result.creditApplied,
        Number(receipt.sale?.grandTotal || 0),
      ),
    returnedValue:
      result.creditApplied,
    remainingAmount:
      result.remainingCredit,
    customerPaid:
      result.amountToPay,
    customerRefund:
      result.refundDue,
    cashDifference:
      result.cashDifference,
  };

  return {
    success: true,
    saleId:
      result.saleId,
    invoiceNumber:
      result.invoiceNumber,
    receipt,
    exchangeCredit:
      receipt.exchangeCredit,
    message:
      result.amountToPay > 0
        ? `Exchange completed. Customer paid PKR ${result.amountToPay.toLocaleString("en-PK")} extra.`
        : result.refundDue > 0
          ? `Exchange completed. Refund PKR ${result.refundDue.toLocaleString("en-PK")} to the customer.`
          : "Exchange completed with no cash difference.",
  };
}

function createDirectExchange(payload = {}) {
  const database = initializeDatabase();
  ensureExchangeCreditSchema(database);

  const transaction = database.transaction(() => {
    const returnResult = createReturn({
      saleId: payload.saleId,
      returnType: "exchange",
      refundMethod: "store_credit",
      notes: payload.notes,
      items: payload.returnItems,
    });

    const creditId = Number(
      returnResult.exchangeCreditId,
    );

    if (!Number.isInteger(creditId) || creditId <= 0) {
      throw new Error(
        "Unable to prepare this exchange.",
      );
    }

    const exchangeResult = createExchangeSale({
      creditId,
      items: payload.replacementItems,
      discount: payload.discount || 0,
      paymentMethod:
        cleanText(payload.paymentMethod) ||
        "cash",
      amountReceived:
        payload.amountReceived || 0,
      referenceNumber:
        payload.referenceNumber,
      notes: payload.notes,
      settleDifference: true,
    });

    return {
      returnResult,
      exchangeResult,
    };
  });

  const result = transaction();

  return {
    success: true,
    returnId:
      result.returnResult.returnId,
    returnNumber:
      result.returnResult.returnNumber,
    returnValue:
      result.returnResult.returnTotal,
    saleId:
      result.exchangeResult.saleId,
    invoiceNumber:
      result.exchangeResult.invoiceNumber,
    receipt:
      result.exchangeResult.receipt,
    exchange:
      result.exchangeResult.exchangeCredit,
    message:
      result.exchangeResult.message,
  };
}

function listReturns(filters = {}) {
  const database = initializeDatabase();
  ensureExchangeCreditSchema(database);

  const search = cleanText(filters.search);
  const conditions = [];
  const parameters = {};

  if (search) {
    conditions.push(`
      (
        r.return_number LIKE @search
        OR s.invoice_number LIKE @search
        OR s.customer_name_snapshot LIKE @search
        OR s.customer_phone_snapshot LIKE @search
        OR ec.credit_number LIKE @search
      )
    `);

    parameters.search = `%${search}%`;
  }

  const whereClause = conditions.length
    ? `WHERE ${conditions.join(" AND ")}`
    : "";

  const returns = database.prepare(`
    SELECT
      r.id,
      r.return_number AS returnNumber,
      r.return_type AS returnType,
      r.return_total AS returnTotal,
      r.refund_amount AS refundAmount,
      r.exchange_credit AS exchangeCredit,
      r.refund_method AS refundMethod,
      r.status,
      r.created_at AS createdAt,

      s.id AS saleId,
      s.invoice_number AS invoiceNumber,
      s.customer_name_snapshot AS customerName,
      s.customer_phone_snapshot AS customerPhone,

      ec.id AS creditId,
      ec.credit_number AS creditNumber,
      COALESCE(ec.remaining_amount, 0) AS creditRemaining,
      ec.status AS creditStatus,

      (
        SELECT ecu.sale_id
        FROM exchange_credit_usage ecu
        WHERE ecu.credit_id = ec.id
        ORDER BY ecu.id DESC
        LIMIT 1
      ) AS replacementSaleId,

      (
        SELECT ns.invoice_number
        FROM exchange_credit_usage ecu
        INNER JOIN sales ns
          ON ns.id = ecu.sale_id
        WHERE ecu.credit_id = ec.id
        ORDER BY ecu.id DESC
        LIMIT 1
      ) AS replacementInvoiceNumber,

      COALESCE(
        (
          SELECT ns.grand_total
          FROM exchange_credit_usage ecu
          INNER JOIN sales ns
            ON ns.id = ecu.sale_id
          WHERE ecu.credit_id = ec.id
          ORDER BY ecu.id DESC
          LIMIT 1
        ),
        0
      ) AS replacementTotal,

      COALESCE(
        (
          SELECT
            MAX(
              0,
              COALESCE(ns.amount_received, 0)
              - COALESCE(ns.change_due, 0)
            )
          FROM exchange_credit_usage ecu
          INNER JOIN sales ns
            ON ns.id = ecu.sale_id
          WHERE ecu.credit_id = ec.id
          ORDER BY ecu.id DESC
          LIMIT 1
        ),
        0
      ) AS customerPaidDifference,

      COALESCE(
        SUM(ri.quantity),
        0
      ) AS totalQuantity,

      COALESCE(
        SUM(
          CASE
            WHEN ri.item_condition = 'restock'
            THEN ri.quantity
            ELSE 0
          END
        ),
        0
      ) AS restockedQuantity,

      COALESCE(
        SUM(
          CASE
            WHEN ri.item_condition = 'damaged'
            THEN ri.quantity
            ELSE 0
          END
        ),
        0
      ) AS damagedQuantity,

      COALESCE(
        SUM(
          CASE
            WHEN ri.item_condition = 'warranty'
            THEN ri.quantity
            ELSE 0
          END
        ),
        0
      ) AS warrantyQuantity

    FROM returns r

    INNER JOIN sales s
      ON s.id = r.sale_id

    LEFT JOIN return_items ri
      ON ri.return_id = r.id

    LEFT JOIN exchange_credits ec
      ON ec.return_id = r.id

    ${whereClause}

    GROUP BY r.id
    ORDER BY r.id DESC
    LIMIT 500
  `).all(parameters);

  const summary = database.prepare(`
    SELECT
      COUNT(*) AS totalReturns,

      COALESCE(
        SUM(
          CASE
            WHEN
              date(r.created_at, 'localtime') =
              date('now', 'localtime')
              AND r.status = 'completed'
            THEN r.return_total
            ELSE 0
          END
        ),
        0
      ) AS todayReturns,

      COALESCE(
        SUM(
          CASE
            WHEN r.status = 'completed'
            THEN r.refund_amount
            ELSE 0
          END
        ),
        0
      ) AS totalRefunded,

      COALESCE(
        SUM(
          CASE
            WHEN r.return_type = 'exchange'
            THEN 1
            ELSE 0
          END
        ),
        0
      ) AS totalExchanges,

      COALESCE(
        SUM(
          CASE
            WHEN
              ec.status IN (
                'available',
                'partially_used'
              )
            THEN ec.remaining_amount
            ELSE 0
          END
        ),
        0
      ) AS exchangeCredit,

      COALESCE(
        SUM(
          CASE
            WHEN
              ec.status IN (
                'available',
                'partially_used'
              )
              AND ec.remaining_amount > 0
            THEN 1
            ELSE 0
          END
        ),
        0
      ) AS exchangeCreditCount,

      COALESCE(
        (
          SELECT SUM(
            CASE
              WHEN ri2.item_condition = 'restock'
              THEN ri2.quantity
              ELSE 0
            END
          )
          FROM return_items ri2
        ),
        0
      ) AS totalRestocked

    FROM returns r

    LEFT JOIN exchange_credits ec
      ON ec.return_id = r.id
  `).get();

  return {
    returns,
    summary,
  };
}

module.exports = {
  getSaleForReturn,
  createReturn,
  listReturns,
  listExchangeCredits,
  createExchangeSale,
  createDirectExchange,
};
