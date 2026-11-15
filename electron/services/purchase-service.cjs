const {
  initializeDatabase,
} = require("../database/database.cjs");

const {
  getSession,
} = require("./auth-service.cjs");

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

function positiveNumber(value, fieldName) {
  const number = Number(value);

  if (!Number.isFinite(number) || number <= 0) {
    throw new Error(
      `${fieldName} must be greater than zero.`,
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
  return getSession()?.user?.id ?? null;
}

function getLocalDateKey() {
  const now = new Date();

  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("");
}

function getToday() {
  const now = new Date();

  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function generateNumber(
  database,
  table,
  column,
  prefix,
) {
  const latest = database
    .prepare(`
      SELECT ${column} AS value
      FROM ${table}
      WHERE ${column} LIKE ?
      ORDER BY id DESC
      LIMIT 1
    `)
    .get(`${prefix}%`);

  let sequence = latest
    ? (Number(
        latest.value.slice(
          prefix.length,
        ),
      ) || 0) + 1
    : 1;

  while (sequence < 10000) {
    const value =
      `${prefix}${String(sequence).padStart(4, "0")}`;

    const duplicate = database
      .prepare(`
        SELECT id
        FROM ${table}
        WHERE ${column} = ?
        LIMIT 1
      `)
      .get(value);

    if (!duplicate) {
      return value;
    }

    sequence += 1;
  }

  throw new Error(
    "Unable to generate record number.",
  );
}

function generateSupplierCode(database) {
  return generateNumber(
    database,
    "suppliers",
    "supplier_code",
    "SUP-",
  );
}

function generatePurchaseNumber(database) {
  return generateNumber(
    database,
    "purchases",
    "purchase_number",
    `PUR-${getLocalDateKey()}-`,
  );
}

function listSuppliers(filters = {}) {
  const database = initializeDatabase();
  const search = cleanText(
    filters.search,
  );

  const status =
    cleanText(filters.status) ||
    "all";

  const conditions = [];
  const parameters = {};

  if (search) {
    conditions.push(`
      (
        s.name LIKE @search
        OR s.phone LIKE @search
        OR s.address LIKE @search
      )
    `);

    parameters.search =
      `%${search}%`;
  }

  if (status === "active") {
    conditions.push(
      "s.is_active = 1",
    );
  } else if (
    status === "inactive"
  ) {
    conditions.push(
      "s.is_active = 0",
    );
  }

  const whereClause =
    conditions.length
      ? `WHERE ${conditions.join(
          " AND ",
        )}`
      : "";

  const suppliers = database
    .prepare(`
      SELECT
        s.id,
        s.supplier_code
          AS supplierCode,
        s.name,
        s.phone,
        s.address,
        s.opening_balance
          AS openingBalance,
        s.current_balance
          AS currentBalance,
        s.current_balance
          AS remainingAmount,
        s.is_active
          AS isActive,
        s.created_at
          AS createdAt,

        MAX(
          0,
          (
            s.opening_balance +
            COALESCE(
              (
                SELECT SUM(
                  p.grand_total
                )
                FROM purchases p
                WHERE
                  p.supplier_id = s.id
                  AND
                  p.status = 'completed'
              ),
              0
            )
          ) -
          s.current_balance
        ) AS paidAmount,

        (
          s.opening_balance +
          COALESCE(
            (
              SELECT SUM(
                p.grand_total
              )
              FROM purchases p
              WHERE
                p.supplier_id = s.id
                AND
                p.status = 'completed'
            ),
            0
          )
        ) AS totalAmount

      FROM suppliers s

      ${whereClause}

      ORDER BY
        s.is_active DESC,
        s.name COLLATE NOCASE
    `)
    .all(parameters);

  return {
    suppliers,
    summary: suppliers.reduce(
      (result, supplier) => {
        const total =
          Math.max(
            0,
            Number(
              supplier.totalAmount || 0,
            ),
          );

        const remaining =
          Math.max(
            0,
            Number(
              supplier.remainingAmount || 0,
            ),
          );

        result.totalAmount += total;
        result.totalPaid +=
          Math.max(
            0,
            total - remaining,
          );
        result.totalPayable +=
          remaining;

        return result;
      },
      {
        totalAmount: 0,
        totalPaid: 0,
        totalPayable: 0,
      },
    ),
  };
}

function createSupplier(payload = {}) {
  const database = initializeDatabase();
  const name = cleanText(payload.name);

  if (!name) {
    throw new Error(
      "Supplier name is required.",
    );
  }

  const openingBalance =
    nonNegativeNumber(
      payload.openingBalance || 0,
      "Opening balance",
    );

  const supplierCode =
    generateSupplierCode(database);

  const result = database
    .prepare(`
      INSERT INTO suppliers (
        supplier_code,
        name,
        phone,
        alternate_phone,
        email,
        address,
        opening_balance,
        current_balance,
        notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      supplierCode,
      name,
      nullableText(payload.phone),
      nullableText(
        payload.alternatePhone,
      ),
      nullableText(payload.email),
      nullableText(payload.address),
      openingBalance,
      openingBalance,
      nullableText(payload.notes),
    );

  return {
    success: true,
    supplierId:
      Number(result.lastInsertRowid),
    supplierCode,
    message:
      "Supplier saved successfully.",
  };
}

function updateSupplier(payload = {}) {
  const database = initializeDatabase();
  const id = Number(payload.id);
  const name = cleanText(payload.name);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(
      "Invalid supplier selected.",
    );
  }

  if (!name) {
    throw new Error(
      "Supplier name is required.",
    );
  }

  const result = database
    .prepare(`
      UPDATE suppliers
      SET
        name = ?,
        phone = ?,
        alternate_phone = ?,
        email = ?,
        address = ?,
        notes = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `)
    .run(
      name,
      nullableText(payload.phone),
      nullableText(
        payload.alternatePhone,
      ),
      nullableText(payload.email),
      nullableText(payload.address),
      nullableText(payload.notes),
      id,
    );

  if (result.changes === 0) {
    throw new Error(
      "Supplier was not found.",
    );
  }

  return {
    success: true,
    message:
      "Supplier updated successfully.",
  };
}

function setSupplierActive(
  supplierId,
  isActive,
) {
  const database = initializeDatabase();
  const id = Number(supplierId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(
      "Invalid supplier selected.",
    );
  }

  const result = database
    .prepare(`
      UPDATE suppliers
      SET
        is_active = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `)
    .run(
      isActive ? 1 : 0,
      id,
    );

  if (result.changes === 0) {
    throw new Error(
      "Supplier was not found.",
    );
  }

  return {
    success: true,
    message: isActive
      ? "Supplier activated successfully."
      : "Supplier deactivated successfully.",
  };
}

function getSupplier(supplierId) {
  const database = initializeDatabase();
  const id = Number(supplierId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(
      "Invalid supplier selected.",
    );
  }

  const supplier = database
    .prepare(`
      SELECT
        id,
        supplier_code AS supplierCode,
        name,
        phone,
        alternate_phone AS alternatePhone,
        email,
        address,
        opening_balance AS openingBalance,
        current_balance AS currentBalance,
        notes,
        is_active AS isActive,
        created_at AS createdAt
      FROM suppliers
      WHERE id = ?
      LIMIT 1
    `)
    .get(id);

  if (!supplier) {
    throw new Error(
      "Supplier was not found.",
    );
  }

  const purchases = database
    .prepare(`
      SELECT
        id,
        purchase_number AS purchaseNumber,
        supplier_invoice_number
          AS supplierInvoiceNumber,
        purchase_date AS purchaseDate,
        grand_total AS grandTotal,
        amount_paid AS amountPaid,
        balance_due AS balanceDue,
        payment_method AS paymentMethod,
        status,
        created_at AS createdAt
      FROM purchases
      WHERE supplier_id = ?
      ORDER BY id DESC
      LIMIT 100
    `)
    .all(id);

  const payments = database
    .prepare(`
      SELECT
        sp.id,
        sp.amount,
        sp.payment_method AS paymentMethod,
        sp.reference_number AS referenceNumber,
        sp.notes,
        sp.created_at AS createdAt,

        p.purchase_number AS purchaseNumber,
        u.full_name AS receivedBy

      FROM supplier_payments sp

      LEFT JOIN purchases p
        ON p.id = sp.purchase_id

      LEFT JOIN users u
        ON u.id = sp.received_by

      WHERE sp.supplier_id = ?
      ORDER BY sp.id DESC
      LIMIT 100
    `)
    .all(id);

  return {
    supplier,
    purchases,
    payments,
  };
}

function searchPurchaseProducts(
  filters = {},
) {
  const database = initializeDatabase();
  const search = cleanText(filters.search);

  if (!search) {
    return [];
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
        p.purchase_price AS purchasePrice,
        p.cash_sale_price AS cashSalePrice,
        p.installment_sale_price
          AS installmentSalePrice,
        p.stock_quantity AS stockQuantity,
        p.track_serials AS trackSerials,

        b.name AS brandName,
        c.name AS categoryName

      FROM products p

      LEFT JOIN brands b
        ON b.id = p.brand_id

      LEFT JOIN categories c
        ON c.id = p.category_id

      WHERE p.is_active = 1
        AND (
          p.name LIKE @search
          OR p.product_code LIKE @search
          OR p.barcode LIKE @search
          OR p.model LIKE @search
          OR b.name LIKE @search
        )

      ORDER BY p.name COLLATE NOCASE
      LIMIT 50
    `)
    .all({
      search: `%${search}%`,
    });
}

function createPurchase(payload = {}) {
  const database = initializeDatabase();
  const supplierId =
    Number(payload.supplierId);

  if (
    !Number.isInteger(supplierId) ||
    supplierId <= 0
  ) {
    throw new Error(
      "Select a supplier.",
    );
  }

  if (
    !Array.isArray(payload.items) ||
    payload.items.length === 0
  ) {
    throw new Error(
      "Add at least one product.",
    );
  }

  const purchaseDate =
    cleanText(payload.purchaseDate) ||
    getToday();

  const discount =
    nonNegativeNumber(
      payload.discount || 0,
      "Discount",
    );

  const transportCharges =
    nonNegativeNumber(
      payload.transportCharges || 0,
      "Transport charges",
    );

  const amountPaid =
    nonNegativeNumber(
      payload.amountPaid || 0,
      "Amount paid",
    );

  const paymentMethod =
    cleanText(payload.paymentMethod) ||
    "cash";

  if (
    ![
      "cash",
      "easypaisa",
      "jazzcash",
      "bank_transfer",
      "credit",
    ].includes(paymentMethod)
  ) {
    throw new Error(
      "Select a valid payment method.",
    );
  }

  const transaction = database.transaction(() => {
    const supplier = database
      .prepare(`
        SELECT
          id,
          name,
          is_active AS isActive
        FROM suppliers
        WHERE id = ?
        LIMIT 1
      `)
      .get(supplierId);

    if (!supplier || supplier.isActive !== 1) {
      throw new Error(
        "Selected supplier is unavailable.",
      );
    }

    const purchaseNumber =
      generatePurchaseNumber(database);

    const preparedItems = [];
    let subtotal = 0;

    for (const rawItem of payload.items) {
      const productId =
        Number(rawItem.productId);

      const quantity =
        positiveInteger(
          rawItem.quantity,
          "Quantity",
        );

      const unitCost =
        positiveNumber(
          rawItem.unitCost,
          "Unit cost",
        );

      const product = database
        .prepare(`
          SELECT
            id,
            product_code AS productCode,
            name,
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
          "One selected product is unavailable.",
        );
      }

      const serialNumbers =
        Array.isArray(
          rawItem.serialNumbers,
        )
          ? rawItem.serialNumbers
              .map((value) =>
                cleanText(value),
              )
              .filter(Boolean)
          : [];

      if (
        product.trackSerials === 1 &&
        serialNumbers.length !== quantity
      ) {
        throw new Error(
          `Enter ${quantity} serial/IMEI value(s) for ${product.name}.`,
        );
      }

      const uniqueSerials =
        new Set(
          serialNumbers.map((value) =>
            value.toLowerCase(),
          ),
        );

      if (
        uniqueSerials.size !==
        serialNumbers.length
      ) {
        throw new Error(
          `Duplicate serial/IMEI entered for ${product.name}.`,
        );
      }

      const lineTotal =
        quantity * unitCost;

      subtotal += lineTotal;

      preparedItems.push({
        product,
        quantity,
        unitCost,
        lineTotal,
        serialNumbers,
      });
    }

    const grandTotal =
      Math.max(
        0,
        subtotal -
          discount +
          transportCharges,
      );

    if (amountPaid > grandTotal) {
      throw new Error(
        "Amount paid cannot exceed purchase total.",
      );
    }

    const balanceDue =
      Number(
        (
          grandTotal -
          amountPaid
        ).toFixed(2),
      );

    const purchaseResult =
      database
        .prepare(`
          INSERT INTO purchases (
            purchase_number,
            supplier_id,
            supplier_invoice_number,
            purchase_date,
            subtotal,
            discount,
            transport_charges,
            grand_total,
            amount_paid,
            balance_due,
            payment_method,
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
            ?,
            ?,
            ?,
            'completed',
            ?,
            ?
          )
        `)
        .run(
          purchaseNumber,
          supplierId,
          nullableText(
            payload.supplierInvoiceNumber,
          ),
          purchaseDate,
          subtotal,
          discount,
          transportCharges,
          grandTotal,
          amountPaid,
          balanceDue,
          paymentMethod,
          nullableText(payload.notes),
          getCurrentUserId(),
        );

    const purchaseId =
      Number(
        purchaseResult.lastInsertRowid,
      );

    const insertItem =
      database.prepare(`
        INSERT INTO purchase_items (
          purchase_id,
          product_id,
          product_name_snapshot,
          product_code_snapshot,
          quantity,
          unit_cost,
          total
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);

    const updateProduct =
      database.prepare(`
        UPDATE products
        SET
          purchase_price = ?,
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
          'purchase',
          ?,
          ?,
          ?,
          'purchase',
          ?,
          ?,
          ?
        )
      `);

    const findSerial =
      database.prepare(`
        SELECT id
        FROM product_serials
        WHERE serial_number = ?
        LIMIT 1
      `);

    const insertSerial =
      database.prepare(`
        INSERT INTO product_serials (
          product_id,
          serial_number,
          status,
          created_at,
          updated_at
        )
        VALUES (?, ?, 'available', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      `);

    for (const item of preparedItems) {
      const current = database
        .prepare(`
          SELECT
            stock_quantity AS stockQuantity
          FROM products
          WHERE id = ?
        `)
        .get(item.product.id);

      const previousStock =
        Number(current.stockQuantity);

      const newStock =
        previousStock +
        item.quantity;

      insertItem.run(
        purchaseId,
        item.product.id,
        item.product.name,
        item.product.productCode,
        item.quantity,
        item.unitCost,
        item.lineTotal,
      );

      updateProduct.run(
        item.unitCost,
        newStock,
        item.product.id,
      );

      insertMovement.run(
        item.product.id,
        item.quantity,
        previousStock,
        newStock,
        purchaseId,
        `Purchase ${purchaseNumber}`,
        getCurrentUserId(),
      );

      for (
        const serialNumber of
        item.serialNumbers
      ) {
        if (findSerial.get(serialNumber)) {
          throw new Error(
            `Serial/IMEI "${serialNumber}" already exists.`,
          );
        }

        insertSerial.run(
          item.product.id,
          serialNumber,
        );
      }
    }

    database
      .prepare(`
        UPDATE suppliers
        SET
          current_balance =
            current_balance + ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `)
      .run(
        balanceDue,
        supplierId,
      );

    if (amountPaid > 0) {
      database
        .prepare(`
          INSERT INTO supplier_payments (
            supplier_id,
            purchase_id,
            amount,
            payment_method,
            notes,
            received_by
          )
          VALUES (?, ?, ?, ?, ?, ?)
        `)
        .run(
          supplierId,
          purchaseId,
          amountPaid,
          paymentMethod === "credit"
            ? "cash"
            : paymentMethod,
          `Initial payment for ${purchaseNumber}`,
          getCurrentUserId(),
        );
    }

    return {
      purchaseId,
      purchaseNumber,
      grandTotal,
      amountPaid,
      balanceDue,
    };
  });

  return {
    success: true,
    ...transaction(),
    message:
      "Purchase saved and stock updated successfully.",
  };
}

function listPurchases(filters = {}) {
  const database = initializeDatabase();
  const search = cleanText(filters.search);
  const supplierId =
    Number(filters.supplierId || 0);

  const conditions = [
    "p.status = 'completed'",
  ];

  const parameters = {};

  if (search) {
    conditions.push(`
      (
        p.purchase_number LIKE @search
        OR p.supplier_invoice_number LIKE @search
        OR s.name LIKE @search
        OR s.phone LIKE @search
      )
    `);

    parameters.search =
      `%${search}%`;
  }

  if (
    Number.isInteger(supplierId) &&
    supplierId > 0
  ) {
    conditions.push(
      "p.supplier_id = @supplierId",
    );

    parameters.supplierId =
      supplierId;
  }

  const purchases = database
    .prepare(`
      SELECT
        p.id,
        p.purchase_number AS purchaseNumber,
        p.supplier_invoice_number
          AS supplierInvoiceNumber,
        p.purchase_date AS purchaseDate,
        p.subtotal,
        p.discount,
        p.transport_charges
          AS transportCharges,
        p.grand_total AS grandTotal,
        p.amount_paid AS amountPaid,
        p.balance_due AS balanceDue,
        p.payment_method AS paymentMethod,
        p.status,
        p.created_at AS createdAt,

        s.id AS supplierId,
        s.name AS supplierName,
        s.phone AS supplierPhone,

        COALESCE(
          (
            SELECT SUM(pi.quantity)
            FROM purchase_items pi
            WHERE pi.purchase_id = p.id
          ),
          0
        ) AS totalUnits,

        COALESCE(
          (
            SELECT COUNT(*)
            FROM purchase_items pi
            WHERE pi.purchase_id = p.id
          ),
          0
        ) AS lineItems

      FROM purchases p

      INNER JOIN suppliers s
        ON s.id = p.supplier_id

      WHERE ${conditions.join(" AND ")}

      ORDER BY
        p.purchase_date DESC,
        p.id DESC

      LIMIT 500
    `)
    .all(parameters);

  const summary = database
    .prepare(`
      SELECT
        COUNT(*) AS totalPurchases,

        COALESCE(
          SUM(grand_total),
          0
        ) AS purchaseValue,

        COALESCE(
          SUM(amount_paid),
          0
        ) AS totalPaid,

        COALESCE(
          SUM(balance_due),
          0
        ) AS outstandingPayable

      FROM purchases
      WHERE status = 'completed'
    `)
    .get();

  return {
    purchases,
    summary,
  };
}

function getPurchase(purchaseId) {
  const database = initializeDatabase();
  const id = Number(purchaseId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(
      "Invalid purchase selected.",
    );
  }

  const purchase = database
    .prepare(`
      SELECT
        p.id,
        p.purchase_number AS purchaseNumber,
        p.supplier_invoice_number
          AS supplierInvoiceNumber,
        p.purchase_date AS purchaseDate,
        p.subtotal,
        p.discount,
        p.transport_charges
          AS transportCharges,
        p.grand_total AS grandTotal,
        p.amount_paid AS amountPaid,
        p.balance_due AS balanceDue,
        p.payment_method AS paymentMethod,
        p.status,
        p.notes,
        p.created_at AS createdAt,

        s.id AS supplierId,
        s.supplier_code AS supplierCode,
        s.name AS supplierName,
        s.phone AS supplierPhone,
        s.address AS supplierAddress

      FROM purchases p

      INNER JOIN suppliers s
        ON s.id = p.supplier_id

      WHERE p.id = ?
      LIMIT 1
    `)
    .get(id);

  if (!purchase) {
    throw new Error(
      "Purchase was not found.",
    );
  }

  const items = database
    .prepare(`
      SELECT
        pi.id,
        pi.product_id AS productId,
        pi.product_name_snapshot
          AS productName,
        pi.product_code_snapshot
          AS productCode,
        pi.quantity,
        pi.unit_cost AS unitCost,
        pi.total
      FROM purchase_items pi
      WHERE pi.purchase_id = ?
      ORDER BY pi.id
    `)
    .all(id);

  return {
    purchase,
    items,
  };
}

/* RANA_SUPPLIER_MANUAL_AMOUNT_START */
function addSupplierAmount(
  payload = {},
) {
  const database = initializeDatabase();

  const supplierId =
    Number(payload.supplierId);

  if (
    !Number.isInteger(supplierId) ||
    supplierId <= 0
  ) {
    throw new Error(
      "Invalid supplier selected.",
    );
  }

  const amount =
    Number(payload.amount);

  if (
    !Number.isFinite(amount) ||
    amount <= 0
  ) {
    throw new Error(
      "Enter a valid supplier amount.",
    );
  }

  const result =
    database
      .prepare(`
        UPDATE suppliers
        SET
          opening_balance =
            opening_balance + ?,
          current_balance =
            current_balance + ?,
          updated_at =
            CURRENT_TIMESTAMP
        WHERE id = ?
      `)
      .run(
        amount,
        amount,
        supplierId,
      );

  if (result.changes === 0) {
    throw new Error(
      "Supplier was not found.",
    );
  }

  return {
    success: true,
    message:
      "Supplier amount added successfully.",
  };
}
/* RANA_SUPPLIER_MANUAL_AMOUNT_END */

function recordSupplierPayment(
  payload = {},
) {
  const database = initializeDatabase();
  const supplierId =
    Number(payload.supplierId);

  if (
    !Number.isInteger(supplierId) ||
    supplierId <= 0
  ) {
    throw new Error(
      "Invalid supplier selected.",
    );
  }

  const amount =
    positiveNumber(
      payload.amount,
      "Payment amount",
    );

  const paymentMethod =
    cleanText(payload.paymentMethod);

  if (
    ![
      "cash",
      "easypaisa",
      "jazzcash",
      "bank_transfer",
    ].includes(paymentMethod)
  ) {
    throw new Error(
      "Select a valid payment method.",
    );
  }

  const transaction = database.transaction(() => {
    const supplier = database
      .prepare(`
        SELECT
          id,
          current_balance AS currentBalance
        FROM suppliers
        WHERE id = ?
        LIMIT 1
      `)
      .get(supplierId);

    if (!supplier) {
      throw new Error(
        "Supplier was not found.",
      );
    }

    if (
      amount >
      Number(supplier.currentBalance) +
        0.009
    ) {
      throw new Error(
        `Maximum payable amount is ${Number(supplier.currentBalance).toFixed(2)}.`,
      );
    }

    let remaining = amount;

    const purchases = database
      .prepare(`
        SELECT
          id,
          balance_due AS balanceDue
        FROM purchases
        WHERE supplier_id = ?
          AND status = 'completed'
          AND balance_due > 0
        ORDER BY purchase_date, id
      `)
      .all(supplierId);

    const updatePurchase =
      database.prepare(`
        UPDATE purchases
        SET
          amount_paid =
            amount_paid + ?,
          balance_due =
            balance_due - ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `);

    let linkedPurchaseId = null;

    for (const purchase of purchases) {
      if (remaining <= 0.009) {
        break;
      }

      const applied =
        Math.min(
          remaining,
          Number(purchase.balanceDue),
        );

      updatePurchase.run(
        applied,
        applied,
        purchase.id,
      );

      if (!linkedPurchaseId) {
        linkedPurchaseId =
          purchase.id;
      }

      remaining -= applied;
    }

    database
      .prepare(`
        UPDATE suppliers
        SET
          current_balance =
            current_balance - ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `)
      .run(
        amount,
        supplierId,
      );

    const paymentResult =
      database
        .prepare(`
          INSERT INTO supplier_payments (
            supplier_id,
            purchase_id,
            amount,
            payment_method,
            reference_number,
            notes,
            received_by
          )
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          supplierId,
          linkedPurchaseId,
          amount,
          paymentMethod,
          nullableText(
            payload.referenceNumber,
          ),
          nullableText(payload.notes),
          getCurrentUserId(),
        );

    return {
      paymentId:
        Number(
          paymentResult.lastInsertRowid,
        ),
    };
  });

  return {
    success: true,
    ...transaction(),
    message:
      "Supplier payment recorded successfully.",
  };
}

module.exports = {
  listSuppliers,
  createSupplier,
  updateSupplier,
  setSupplierActive,
  getSupplier,
  searchPurchaseProducts,
  createPurchase,
  listPurchases,
  getPurchase,
  addSupplierAmount,
  recordSupplierPayment,
};
