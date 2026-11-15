const {
  initializeDatabase,
} = require("../database/database.cjs");

const {
  getSession,
} = require("./auth-service.cjs");

const {
  verifyPassword,
} = require("../security/password.cjs");
const {
  resolveCustomerIdForSale,
} = require("./customer-service.cjs");

function cleanText(value) {
  return typeof value === "string"
    ? value.trim()
    : "";
}

function nullableText(value) {
  const cleaned = cleanText(value);
  return cleaned || null;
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

function positiveInteger(value, fieldName) {
  const number = Number(value);

  if (!Number.isInteger(number) || number <= 0) {
    throw new Error(
      `${fieldName} must be a whole number greater than zero.`,
    );
  }

  return number;
}

function getCurrentUserId() {
  const session = getSession();
  return session?.user?.id ?? null;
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

function verifyAdmin(database, password) {
  const supplied =
    typeof password === "string"
      ? password
      : "";

  if (!supplied) {
    throw new Error(
      "Admin password is required to edit a saved bill.",
    );
  }

  const admins = database.prepare(`
    SELECT
      id,
      password_hash AS passwordHash
    FROM users
    WHERE role = 'admin'
      AND is_active = 1
    ORDER BY id
  `).all();

  const admin = admins.find((row) =>
    verifyPassword(
      supplied,
      row.passwordHash,
    ),
  );

  if (!admin) {
    throw new Error(
      "Admin password is incorrect.",
    );
  }

  return admin;
}

function ensureCorrectionAudit(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS correction_audit (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      entity_type TEXT NOT NULL,
      entity_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      before_json TEXT,
      after_json TEXT,
      admin_user_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (admin_user_id)
        REFERENCES users(id)
        ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_correction_audit_entity
      ON correction_audit(entity_type, entity_id, id DESC);
  `);
}

function writeCorrectionAudit(
  database,
  {
    entityType,
    entityId,
    action,
    before,
    after,
    adminUserId,
  },
) {
  ensureCorrectionAudit(database);

  database.prepare(`
    INSERT INTO correction_audit (
      entity_type,
      entity_id,
      action,
      before_json,
      after_json,
      admin_user_id
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    entityType,
    entityId,
    action,
    JSON.stringify(before ?? null),
    JSON.stringify(after ?? null),
    adminUserId || null,
  );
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

function generateInvoiceNumber(database) {
  const dateKey = getLocalDateKey();
  const prefix = `RE-${dateKey}-`;

  const existing = database
    .prepare(`
      SELECT invoice_number AS invoiceNumber
      FROM sales
      WHERE invoice_number LIKE ?
      ORDER BY id DESC
      LIMIT 1
    `)
    .get(`${prefix}%`);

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

    const duplicate = database
      .prepare(`
        SELECT id
        FROM sales
        WHERE invoice_number = ?
        LIMIT 1
      `)
      .get(invoiceNumber);

    if (!duplicate) {
      return invoiceNumber;
    }

    sequence += 1;
  }

  throw new Error(
    "Unable to generate invoice number.",
  );
}

function searchSellableProducts(filters = {}) {
  const database = initializeDatabase();
  const search = cleanText(filters.search);
  const categoryId = Number(filters.categoryId);

  if (!search) {
    return [];
  }

  const conditions = [
    "p.is_active = 1",
    "p.stock_quantity > 0",
    `(
      p.name LIKE @search
      OR p.product_code LIKE @search
      OR p.barcode LIKE @search
      OR p.model LIKE @search
      OR b.name LIKE @search
    )`,
  ];

  const parameters = {
    search: `%${search}%`,
  };

  if (
    Number.isInteger(categoryId) &&
    categoryId > 0
  ) {
    conditions.push(
      "p.category_id = @categoryId",
    );

    parameters.categoryId = categoryId;
  }

  return database
    .prepare(`
      SELECT
        p.id,
        p.product_code AS productCode,
        p.barcode,
        p.name,
        p.model,
        p.variant,
        p.color,
        p.purchase_price AS purchasePrice,
        p.cash_sale_price AS cashSalePrice,
        p.installment_sale_price
          AS installmentSalePrice,
        p.stock_quantity AS stockQuantity,
        p.track_serials AS trackSerials,

        b.name AS brandName,
        c.name AS categoryName,

        (
          SELECT COUNT(*)
          FROM product_serials ps
          WHERE ps.product_id = p.id
            AND ps.status = 'available'
        ) AS availableSerialCount

      FROM products p

      LEFT JOIN brands b
        ON b.id = p.brand_id

      LEFT JOIN categories c
        ON c.id = p.category_id

      WHERE ${conditions.join(" AND ")}

      ORDER BY
        CASE
          WHEN p.product_code = @exactSearch
          THEN 0
          WHEN p.barcode = @exactSearch
          THEN 1
          ELSE 2
        END,
        p.name COLLATE NOCASE

      LIMIT 50
    `)
    .all({
      ...parameters,
      exactSearch: search,
    });
}

function getAvailableSerials(productId) {
  const database = initializeDatabase();
  const id = Number(productId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Invalid product selected.");
  }

  return database
    .prepare(`
      SELECT
        id,
        serial_number AS serialNumber
      FROM product_serials
      WHERE product_id = ?
        AND status = 'available'
      ORDER BY serial_number COLLATE NOCASE
    `)
    .all(id);
}

function getSale(saleId) {
  const database = initializeDatabase();
  const id = Number(saleId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Invalid sale selected.");
  }

  const sale = database
    .prepare(`
      SELECT
        s.id,
        s.invoice_number AS invoiceNumber,
        s.sale_type AS saleType,
        s.customer_id AS customerId,
        s.customer_name_snapshot
          AS customerName,
        s.customer_phone_snapshot
          AS customerPhone,
        s.subtotal,
        s.discount,
        s.grand_total AS grandTotal,
        s.amount_received AS amountReceived,
        s.change_due AS changeDue,
        s.balance_due AS balanceDue,
        s.payment_method AS paymentMethod,

        (
          SELECT sp.reference_number
          FROM sale_payments sp
          WHERE sp.sale_id = s.id
          ORDER BY sp.id
          LIMIT 1
        ) AS paymentReference,

        s.status,
        s.notes,
        s.created_at AS createdAt,

        u.full_name AS createdBy

      FROM sales s

      LEFT JOIN users u
        ON u.id = s.created_by

      WHERE s.id = ?
      LIMIT 1
    `)
    .get(id);

  if (!sale) {
    throw new Error("Sale was not found.");
  }

  const items = database
    .prepare(`
      SELECT
        product_id AS productId,
        product_name_snapshot AS productName,
        product_code_snapshot AS productCode,
        unit_price AS unitPrice,
        purchase_price_snapshot
          AS purchasePrice,
        SUM(quantity) AS quantity,
        SUM(discount) AS discount,
        SUM(total) AS total,
        GROUP_CONCAT(
          CASE
            WHEN serial_number_snapshot IS NOT NULL
            THEN serial_number_snapshot
          END,
          ', '
        ) AS serialNumbers

      FROM sale_items
      WHERE sale_id = ?

      GROUP BY
        product_id,
        product_name_snapshot,
        product_code_snapshot,
        unit_price,
        purchase_price_snapshot

      ORDER BY MIN(id)
    `)
    .all(id);

  const rawItems = database
    .prepare(`
      SELECT
        id,
        product_id AS productId,
        product_name_snapshot AS productName,
        product_code_snapshot AS productCode,
        serial_id AS serialId,
        serial_number_snapshot AS serialNumber,
        quantity,
        unit_price AS unitPrice,
        purchase_price_snapshot AS purchasePrice,
        discount,
        total,
        returned_quantity AS returnedQuantity
      FROM sale_items
      WHERE sale_id = ?
      ORDER BY id
    `)
    .all(id);

  const payments = database
    .prepare(`
      SELECT
        id,
        amount,
        payment_method AS paymentMethod,
        reference_number AS referenceNumber,
        notes,
        created_at AS createdAt
      FROM sale_payments
      WHERE sale_id = ?
      ORDER BY id
    `)
    .all(id);

  const hasExchangeCreditTables = Boolean(
    database.prepare(`
      SELECT 1
      FROM sqlite_master
      WHERE
        type = 'table'
        AND name = 'exchange_credit_usage'
      LIMIT 1
    `).get(),
  ) && Boolean(
    database.prepare(`
      SELECT 1
      FROM sqlite_master
      WHERE
        type = 'table'
        AND name = 'exchange_credits'
      LIMIT 1
    `).get(),
  );

  const exchangeCredit =
    hasExchangeCreditTables
      ? database.prepare(`
          SELECT
            ec.credit_number AS creditNumber,
            r.return_number AS returnNumber,
            ecu.amount AS appliedAmount,
            ec.remaining_amount AS remainingAmount

          FROM exchange_credit_usage ecu

          INNER JOIN exchange_credits ec
            ON ec.id = ecu.credit_id

          INNER JOIN returns r
            ON r.id = ec.return_id

          WHERE ecu.sale_id = ?
          ORDER BY ecu.id
          LIMIT 1
        `).get(id) || null
      : null;

  const completedReturnCount =
    tableExists(database, "returns")
      ? Number(
          database.prepare(`
            SELECT COUNT(*) AS count
            FROM returns
            WHERE sale_id = ?
              AND status = 'completed'
          `).get(id)?.count || 0,
        )
      : 0;

  const financialLocked =
    completedReturnCount > 0 ||
    Boolean(exchangeCredit) ||
    [
      "returned",
      "partially_returned",
    ].includes(
      String(sale.status || ""),
    );

  const correctionMode = {
    financialLocked,
    reason:
      financialLocked
        ? "This bill has a linked return/exchange. Customer/contact/reference/notes can be corrected, but item quantities and financial totals stay locked so return history remains consistent."
        : "",
  };

  return {
    sale,
    items,
    rawItems,
    payments,
    exchangeCredit,
    correctionMode,
  };
}

function createSale(payload = {}) {
  const database = initializeDatabase();

  if (!Array.isArray(payload.items) ||
      payload.items.length === 0) {
    throw new Error(
      "Add at least one product to the bill.",
    );
  }

  const paymentMethod =
    cleanText(payload.paymentMethod);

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
    nullableText(payload.referenceNumber);

  const customerName =
    cleanText(payload.customerName) ||
    "Walk-in Customer";

  const customerPhone =
    nullableText(payload.customerPhone);

  const notes = nullableText(payload.notes);

  const transaction = database.transaction(() => {
    const invoiceNumber =
      generateInvoiceNumber(database);

    const customerId =
      resolveCustomerIdForSale(
        database,
        customerName,
        customerPhone,
      );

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
          "A cart product is invalid.",
        );
      }

      const quantity = positiveInteger(
        inputItem.quantity,
        "Quantity",
      );

      const product = database
        .prepare(`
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
        `)
        .get(productId);

      if (!product || product.isActive !== 1) {
        throw new Error(
          "One of the selected products is unavailable.",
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

      const itemTotal = unitPrice * quantity;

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

    const grandTotal = subtotal - discount;

    if (amountReceived < grandTotal) {
      throw new Error(
        "Amount received cannot be less than the grand total.",
      );
    }

    const changeDue =
      paymentMethod === "cash"
        ? amountReceived - grandTotal
        : 0;

    const saleResult = database
      .prepare(`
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
      `)
      .run(
        invoiceNumber,
        customerId,
        customerName,
        customerPhone,
        subtotal,
        discount,
        grandTotal,
        amountReceived,
        changeDue,
        paymentMethod,
        notes,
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

    const updateProductStock =
      database.prepare(`
        UPDATE products
        SET
          stock_quantity = ?,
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

    const findAvailableSerial =
      database.prepare(`
        SELECT
          id,
          serial_number AS serialNumber
        FROM product_serials
        WHERE product_id = ?
          AND serial_number = ?
          AND status = 'available'
        LIMIT 1
      `);

    const markSerialSold =
      database.prepare(`
        UPDATE product_serials
        SET
          status = 'sold',
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `);

    for (const item of preparedItems) {
      const currentProduct = database
        .prepare(`
          SELECT stock_quantity AS stockQuantity
          FROM products
          WHERE id = ?
        `)
        .get(item.product.id);

      const previousStock =
        currentProduct.stockQuantity;

      const newStock =
        previousStock - item.quantity;

      if (newStock < 0) {
        throw new Error(
          `${item.product.name} does not have enough stock.`,
        );
      }

      if (item.product.trackSerials === 1) {
        for (
          const serialNumber of
          item.serialNumbers
        ) {
          const serial =
            findAvailableSerial.get(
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
        `Invoice ${invoiceNumber}`,
        getCurrentUserId(),
      );
    }

    if (grandTotal > 0) {
      database
        .prepare(`
          INSERT INTO sale_payments (
            sale_id,
            amount,
            payment_method,
            reference_number,
            notes,
            received_by
          )
          VALUES (?, ?, ?, ?, ?, ?)
        `)
        .run(
          saleId,
          grandTotal,
          paymentMethod,
          referenceNumber,
          notes,
          getCurrentUserId(),
        );
    }

    return saleId;
  });

  const saleId = transaction();
  const receipt = getSale(saleId);

  return {
    success: true,
    saleId,
    invoiceNumber:
      receipt.sale.invoiceNumber,
    receipt,
    message: "Sale completed successfully.",
  };
}

function updateSale(payload = {}) {
  const database = initializeDatabase();

  const saleId =
    Number(payload.saleId);

  if (
    !Number.isInteger(saleId) ||
    saleId <= 0
  ) {
    throw new Error(
      "Invalid sale selected.",
    );
  }

  const admin =
    verifyAdmin(
      database,
      payload.adminPassword,
    );

  const transaction =
    database.transaction(() => {
      const before =
        getSale(saleId);

      if (
        String(before.sale.saleType || "")
          .toLowerCase() ===
        "installment"
      ) {
        throw new Error(
          "Installment sale payments must be corrected from the installment account.",
        );
      }

      const customerName =
        cleanText(
          payload.customerName,
        ) ||
        "Walk-in Customer";

      const customerPhone =
        nullableText(
          payload.customerPhone,
        );

      const notes =
        nullableText(
          payload.notes,
        );

      const paymentReference =
        nullableText(
          payload.paymentReference,
        );

      const firstPayment =
        database.prepare(`
          SELECT
            id,
            payment_method AS paymentMethod
          FROM sale_payments
          WHERE sale_id = ?
          ORDER BY id
          LIMIT 1
        `).get(saleId);

      if (
        before.correctionMode
          ?.financialLocked
      ) {
        database.prepare(`
          UPDATE sales
          SET
            customer_name_snapshot = ?,
            customer_phone_snapshot = ?,
            notes = ?,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(
          customerName,
          customerPhone,
          notes,
          saleId,
        );

        if (firstPayment) {
          database.prepare(`
            UPDATE sale_payments
            SET reference_number = ?
            WHERE id = ?
          `).run(
            paymentReference,
            firstPayment.id,
          );
        }
      } else {
        const paymentMethod =
          cleanText(
            payload.paymentMethod,
          );

        const validPaymentMethods =
          new Set([
            "cash",
            "easypaisa",
            "jazzcash",
            "bank_transfer",
          ]);

        if (
          !validPaymentMethods.has(
            paymentMethod,
          )
        ) {
          throw new Error(
            "Select a valid payment method.",
          );
        }

        const discount =
          nonNegativeNumber(
            payload.discount || 0,
            "Discount",
          );

        const amountReceived =
          nonNegativeNumber(
            payload.amountReceived || 0,
            "Amount received",
          );

        if (
          !Array.isArray(payload.items) ||
          payload.items.length !==
            before.rawItems.length
        ) {
          throw new Error(
            "The correction must include every original bill line.",
          );
        }

        const inputById =
          new Map(
            payload.items.map(
              (item) => [
                Number(item.id),
                item,
              ],
            ),
          );

        let subtotal = 0;
        let remainingLineCount = 0;

        for (
          const oldItem of
          before.rawItems
        ) {
          const input =
            inputById.get(
              Number(oldItem.id),
            );

          if (!input) {
            throw new Error(
              "A bill line is missing from the correction.",
            );
          }

          const quantity =
            Number(input.quantity);

          if (
            !Number.isInteger(quantity) ||
            quantity < 0
          ) {
            throw new Error(
              `${oldItem.productName} quantity must be a whole number of zero or greater.`,
            );
          }

          if (
            Number(
              oldItem.returnedQuantity ||
                0,
            ) > quantity
          ) {
            throw new Error(
              `${oldItem.productName} quantity cannot be lower than its already returned quantity.`,
            );
          }

          if (
            oldItem.serialId &&
            ![0, 1].includes(quantity)
          ) {
            throw new Error(
              `Serial/IMEI line ${oldItem.serialNumber} can only be kept as 1 or removed as 0.`,
            );
          }

          const unitPrice =
            nonNegativeNumber(
              input.unitPrice,
              "Unit price",
            );

          const oldQuantity =
            Number(
              oldItem.quantity || 0,
            );

          const delta =
            oldQuantity - quantity;

          if (delta !== 0) {
            const product =
              database.prepare(`
                SELECT
                  stock_quantity AS stockQuantity
                FROM products
                WHERE id = ?
                LIMIT 1
              `).get(
                oldItem.productId,
              );

            if (!product) {
              throw new Error(
                `${oldItem.productName} product record was not found.`,
              );
            }

            const previousStock =
              Number(
                product.stockQuantity ||
                  0,
              );

            const newStock =
              previousStock + delta;

            if (newStock < 0) {
              throw new Error(
                `${oldItem.productName} does not have enough current stock to increase the saved bill quantity.`,
              );
            }

            database.prepare(`
              UPDATE products
              SET
                stock_quantity = ?,
                updated_at = CURRENT_TIMESTAMP
              WHERE id = ?
            `).run(
              newStock,
              oldItem.productId,
            );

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
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            `).run(
              oldItem.productId,
              delta > 0
                ? "adjustment_in"
                : "adjustment_out",
              Math.abs(delta),
              previousStock,
              newStock,
              "sale_correction",
              saleId,
              `Admin correction for invoice ${before.sale.invoiceNumber}`,
              admin.id,
            );

            if (oldItem.serialId) {
              database.prepare(`
                UPDATE product_serials
                SET
                  status = ?,
                  updated_at = CURRENT_TIMESTAMP
                WHERE id = ?
              `).run(
                quantity === 0
                  ? "available"
                  : "sold",
                oldItem.serialId,
              );
            }
          }

          if (quantity === 0) {
            database.prepare(`
              DELETE FROM sale_items
              WHERE id = ?
            `).run(
              oldItem.id,
            );

            continue;
          }

          const lineTotal =
            Number(
              (
                quantity *
                unitPrice
              ).toFixed(2),
            );

          database.prepare(`
            UPDATE sale_items
            SET
              quantity = ?,
              unit_price = ?,
              total = ?
            WHERE id = ?
          `).run(
            quantity,
            unitPrice,
            lineTotal,
            oldItem.id,
          );

          subtotal += lineTotal;
          remainingLineCount += 1;
        }

        if (remainingLineCount <= 0) {
          throw new Error(
            "A saved bill must keep at least one item.",
          );
        }

        subtotal =
          Number(subtotal.toFixed(2));

        if (
          discount >
            subtotal + 0.009
        ) {
          throw new Error(
            "Discount cannot exceed subtotal.",
          );
        }

        const grandTotal =
          Number(
            (
              subtotal -
              discount
            ).toFixed(2),
          );

        if (
          amountReceived <
            grandTotal - 0.009
        ) {
          throw new Error(
            "Amount received cannot be less than the corrected grand total.",
          );
        }

        const changeDue =
          paymentMethod === "cash"
            ? Number(
                (
                  amountReceived -
                  grandTotal
                ).toFixed(2),
              )
            : 0;

        database.prepare(`
          UPDATE sales
          SET
            customer_name_snapshot = ?,
            customer_phone_snapshot = ?,
            subtotal = ?,
            discount = ?,
            grand_total = ?,
            amount_received = ?,
            change_due = ?,
            balance_due = 0,
            payment_method = ?,
            notes = ?,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(
          customerName,
          customerPhone,
          subtotal,
          Number(
            discount.toFixed(2),
          ),
          grandTotal,
          Number(
            amountReceived.toFixed(2),
          ),
          changeDue,
          paymentMethod,
          notes,
          saleId,
        );

        if (grandTotal > 0) {
          if (firstPayment) {
            database.prepare(`
              UPDATE sale_payments
              SET
                amount = ?,
                payment_method = ?,
                reference_number = ?,
                notes = ?
              WHERE id = ?
            `).run(
              grandTotal,
              paymentMethod,
              paymentReference,
              notes,
              firstPayment.id,
            );

            database.prepare(`
              DELETE FROM sale_payments
              WHERE sale_id = ?
                AND id <> ?
            `).run(
              saleId,
              firstPayment.id,
            );
          } else {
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
              grandTotal,
              paymentMethod,
              paymentReference,
              notes,
              admin.id,
            );
          }
        } else {
          database.prepare(`
            DELETE FROM sale_payments
            WHERE sale_id = ?
          `).run(saleId);
        }
      }

      const after =
        getSale(saleId);

      writeCorrectionAudit(
        database,
        {
          entityType:
            "sale",
          entityId:
            saleId,
          action:
            before.correctionMode
              ?.financialLocked
              ? "admin_metadata_correction"
              : "admin_bill_correction",
          before,
          after,
          adminUserId:
            admin.id,
        },
      );

      return after;
    });

  return {
    success: true,
    receipt:
      transaction(),
    message:
      "Bill corrected successfully. Sales, stock, profit and dashboard totals now use the corrected bill.",
  };
}

function listSales(filters = {}) {
  const database = initializeDatabase();
  const search = cleanText(filters.search);

  const parameters = {};

  const directConditions = [
    `lower(COALESCE(s.sale_type, 'cash')) <> 'installment'`,
  ];

  if (search) {
    directConditions.push(`(
      s.invoice_number LIKE @search
      OR s.customer_name_snapshot LIKE @search
      OR s.customer_phone_snapshot LIKE @search
    )`);

    parameters.search = `%${search}%`;
  }

  const directWhere =
    `WHERE ${directConditions.join(" AND ")}`;

  const hasReturns = Boolean(
    database.prepare(`
      SELECT 1
      FROM sqlite_master
      WHERE type = 'table'
        AND name = 'returns'
      LIMIT 1
    `).get(),
  );

  const hasReturnItems = Boolean(
    database.prepare(`
      SELECT 1
      FROM sqlite_master
      WHERE type = 'table'
        AND name = 'return_items'
      LIMIT 1
    `).get(),
  );

  const returnedTotalExpression =
    hasReturns
      ? `
        COALESCE(
          (
            SELECT SUM(r.return_total)
            FROM returns r
            WHERE
              r.sale_id = s.id
              AND r.status = 'completed'
          ),
          0
        )
      `
      : "0";

  const returnedProfitExpression =
    hasReturns && hasReturnItems
      ? `
        COALESCE(
          (
            SELECT SUM(
              ri.total -
              (
                COALESCE(
                  returned_item.purchase_price_snapshot,
                  0
                )
                *
                ri.quantity
              )
            )
            FROM returns returned_record
            INNER JOIN return_items ri
              ON ri.return_id =
                returned_record.id
            INNER JOIN sale_items returned_item
              ON returned_item.id =
                ri.sale_item_id
            WHERE
              returned_record.sale_id = s.id
              AND returned_record.status =
                'completed'
          ),
          0
        )
      `
      : "0";

  const sales = database
    .prepare(`
      SELECT
        s.id,
        s.invoice_number AS invoiceNumber,
        s.customer_name_snapshot AS customerName,
        s.customer_phone_snapshot AS customerPhone,
        s.sale_type AS saleType,
        s.subtotal,
        s.discount,
        s.grand_total AS grandTotal,
        s.amount_received AS amountReceived,
        s.change_due AS changeDue,
        s.balance_due AS balanceDue,
        s.payment_method AS paymentMethod,

        (
          SELECT sp.reference_number
          FROM sale_payments sp
          WHERE sp.sale_id = s.id
          ORDER BY sp.id
          LIMIT 1
        ) AS paymentReference,

        s.status,
        s.created_at AS createdAt,

        COUNT(si.id) AS lineCount,

        COALESCE(
          SUM(si.quantity),
          0
        ) AS totalQuantity,

        COALESCE(
          SUM(
            si.total -
            (
              si.purchase_price_snapshot *
              si.quantity
            )
          ),
          0
        ) - s.discount AS profit,

        ${returnedTotalExpression}
          AS returnedTotal,

        ${returnedProfitExpression}
          AS returnedProfit,

        MAX(
          0,
          s.grand_total -
          ${returnedTotalExpression}
        ) AS netGrandTotal,

        (
          COALESCE(
            SUM(
              si.total -
              (
                si.purchase_price_snapshot *
                si.quantity
              )
            ),
            0
          )
          -
          s.discount
          -
          ${returnedProfitExpression}
        ) AS netProfit

      FROM sales s

      LEFT JOIN sale_items si
        ON si.sale_id = s.id

      ${directWhere}

      GROUP BY s.id
      ORDER BY s.id DESC
      LIMIT 500
    `)
    .all(parameters);

  let returnEvents = [];

  if (hasReturns) {
    const returnedProfitSelect =
      hasReturnItems
        ? `
          COALESCE(
            SUM(
              ri.total -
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
          )
        `
        : "0";

    const returnItemJoins =
      hasReturnItems
        ? `
          LEFT JOIN return_items ri
            ON ri.return_id = r.id

          LEFT JOIN sale_items si
            ON si.id = ri.sale_item_id
        `
        : "";

    returnEvents = database
      .prepare(`
        SELECT
          r.id,
          r.sale_id AS saleId,
          r.return_number AS returnNumber,
          r.return_total AS returnTotal,
          r.created_at AS createdAt,

          ${returnedProfitSelect}
            AS returnedProfit

        FROM returns r

        INNER JOIN sales original_sale
          ON original_sale.id = r.sale_id

        ${returnItemJoins}

        WHERE
          r.status = 'completed'
          AND lower(
            COALESCE(
              original_sale.sale_type,
              'cash'
            )
          ) <> 'installment'

        GROUP BY r.id
        ORDER BY r.id DESC
      `)
      .all();
  }

  let installmentReceipts = [];

  const hasInstallmentPayments = Boolean(
    database.prepare(`
      SELECT 1
      FROM sqlite_master
      WHERE type = 'table'
        AND name = 'installment_payments'
      LIMIT 1
    `).get(),
  );

  const hasInstallmentAccounts = Boolean(
    database.prepare(`
      SELECT 1
      FROM sqlite_master
      WHERE type = 'table'
        AND name = 'installment_accounts'
      LIMIT 1
    `).get(),
  );

  if (
    hasInstallmentPayments &&
    hasInstallmentAccounts
  ) {
    const receiptConditions = [];
    const receiptParameters = {};

    if (search) {
      receiptConditions.push(`(
        ia.account_number LIKE @search
        OR s.invoice_number LIKE @search
        OR c.full_name LIKE @search
        OR c.phone LIKE @search
        OR EXISTS (
          SELECT 1
          FROM sale_items receipt_item
          WHERE
            receipt_item.sale_id = ia.sale_id
            AND receipt_item.product_name_snapshot
              LIKE @search
        )
      )`);

      receiptParameters.search =
        `%${search}%`;
    }

    const receiptWhere =
      receiptConditions.length > 0
        ? `WHERE ${receiptConditions.join(" AND ")}`
        : "";

    installmentReceipts = database
      .prepare(`
        SELECT
          ip.id AS paymentId,
          ip.account_id AS accountId,
          ip.amount,
          ip.payment_method AS paymentMethod,
          ip.reference_number AS paymentReference,
          ip.is_down_payment AS isDownPayment,
          ip.created_at AS createdAt,

          ia.account_number AS accountNumber,
          ia.total_price AS totalPrice,
          ia.down_payment AS downPayment,
          ia.outstanding_balance AS remainingBalance,
          ia.status AS accountStatus,

          s.id AS saleId,
          s.invoice_number AS invoiceNumber,

          c.full_name AS customerName,
          c.phone AS customerPhone,

          COALESCE(
            (
              SELECT GROUP_CONCAT(
                productName,
                ', '
              )
              FROM (
                SELECT DISTINCT
                  receipt_item.product_name_snapshot
                    AS productName
                FROM sale_items receipt_item
                WHERE
                  receipt_item.sale_id =
                    ia.sale_id
              )
            ),
            'Installment Product'
          ) AS products

        FROM installment_payments ip

        INNER JOIN installment_accounts ia
          ON ia.id = ip.account_id

        INNER JOIN sales s
          ON s.id = ia.sale_id

        INNER JOIN customers c
          ON c.id = ia.customer_id

        ${receiptWhere}

        ORDER BY ip.id DESC
        LIMIT 500
      `)
      .all(receiptParameters);
  }

  return {
    sales,
    returnEvents,
    installmentReceipts,
  };
}

module.exports = {
  searchSellableProducts,
  getAvailableSerials,
  createSale,
  listSales,
  getSale,
  updateSale,
};
