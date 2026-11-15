const { initializeDatabase } = require("../database/database.cjs");
const { getSession } = require("./auth-service.cjs");
const { verifyPassword } = require("../security/password.cjs");
const { resolveCustomerIdForSale } = require("./customer-service.cjs");

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function nullable(value) {
  return text(value) || null;
}

const ALLOWED_BANKS = new Set([
  "Al-Falah",
  "Habib Metro",
  "Meezan Bank",
]);

function paymentReference(
  method,
  bankName,
  referenceNumber,
) {
  const reference =
    text(referenceNumber);

  if (method !== "bank_transfer") {
    return reference || null;
  }

  const bank =
    text(bankName);

  if (!ALLOWED_BANKS.has(bank)) {
    throw new Error(
      "Select Al-Falah, Habib Metro or Meezan Bank.",
    );
  }

  return [
    bank,
    reference,
  ]
    .filter(Boolean)
    .join(" | ");
}

function positive(value, name) {
  const number = Number(value);
  if (!Number.isFinite(number) || number <= 0) {
    throw new Error(`${name} must be greater than zero.`);
  }
  return number;
}

function whole(value, name) {
  const number = Number(value);
  if (!Number.isInteger(number) || number <= 0) {
    throw new Error(`${name} must be a whole number greater than zero.`);
  }
  return number;
}

function userId() {
  return getSession()?.user?.id ?? null;
}

function nonNegative(value, name) {
  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    throw new Error(`${name} must be zero or greater.`);
  }

  return number;
}

function verifyAdmin(database, password) {
  const supplied =
    typeof password === "string"
      ? password
      : "";

  if (!supplied) {
    throw new Error(
      "Admin password is required to edit a saved bill or payment.",
    );
  }

  const admins = database.prepare(`
    SELECT
      id,
      full_name AS fullName,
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

function syncInstallmentSalePayments(
  database,
  accountId,
) {
  const account = database.prepare(`
    SELECT
      id,
      sale_id AS saleId,
      account_number AS accountNumber
    FROM installment_accounts
    WHERE id = ?
    LIMIT 1
  `).get(accountId);

  if (!account) {
    throw new Error(
      "Installment account was not found.",
    );
  }

  const downNote =
    `Down payment for ${account.accountNumber}`;

  const regularNote =
    `Installment payment for ${account.accountNumber}`;

  database.prepare(`
    DELETE FROM sale_payments
    WHERE sale_id = ?
      AND notes IN (?, ?)
  `).run(
    account.saleId,
    downNote,
    regularNote,
  );

  const payments = database.prepare(`
    SELECT
      amount,
      payment_method AS paymentMethod,
      reference_number AS referenceNumber,
      is_down_payment AS isDownPayment,
      received_by AS receivedBy,
      created_at AS createdAt
    FROM installment_payments
    WHERE account_id = ?
    ORDER BY id
  `).all(accountId);

  const insert = database.prepare(`
    INSERT INTO sale_payments (
      sale_id,
      amount,
      payment_method,
      reference_number,
      notes,
      received_by,
      created_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  for (const payment of payments) {
    insert.run(
      account.saleId,
      Number(payment.amount || 0),
      payment.paymentMethod,
      payment.referenceNumber || null,
      payment.isDownPayment
        ? downNote
        : regularNote,
      payment.receivedBy || null,
      payment.createdAt,
    );
  }
}

function rebuildInstallmentAccount(
  database,
  accountId,
  options = {},
) {
  const account = database.prepare(`
    SELECT
      id,
      sale_id AS saleId,
      total_price AS totalPrice,
      down_payment AS downPayment,
      financed_amount AS financedAmount,
      installment_count AS installmentCount
    FROM installment_accounts
    WHERE id = ?
    LIMIT 1
  `).get(accountId);

  if (!account) {
    throw new Error(
      "Installment account was not found.",
    );
  }

  let financed =
    Number(account.financedAmount || 0);

  if (options.rebuildScheduleAmounts) {
    financed = Number(
      (
        Number(account.totalPrice || 0) -
        Number(account.downPayment || 0)
      ).toFixed(2),
    );

    const count =
      Number(account.installmentCount || 0);

    if (
      !Number.isInteger(count) ||
      count <= 0
    ) {
      throw new Error(
        "Installment schedule is invalid.",
      );
    }

    const regularAmount =
      Number((financed / count).toFixed(2));

    const rows = database.prepare(`
      SELECT id, installment_number AS installmentNumber
      FROM installment_schedule
      WHERE account_id = ?
      ORDER BY installment_number
    `).all(accountId);

    if (rows.length !== count) {
      throw new Error(
        "Installment schedule row count does not match the account.",
      );
    }

    let allocated = 0;

    const updateAmount = database.prepare(`
      UPDATE installment_schedule
      SET
        amount = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);

    for (
      let index = 0;
      index < rows.length;
      index += 1
    ) {
      const amount =
        index === rows.length - 1
          ? Number(
              (financed - allocated).toFixed(2),
            )
          : regularAmount;

      updateAmount.run(
        amount,
        rows[index].id,
      );

      allocated =
        Number((allocated + amount).toFixed(2));
    }

    database.prepare(`
      UPDATE installment_accounts
      SET
        financed_amount = ?,
        installment_amount = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(
      financed,
      regularAmount,
      accountId,
    );

    database.prepare(`
      UPDATE sales
      SET
        amount_received = ?,
        balance_due = ?
      WHERE id = ?
    `).run(
      Number(account.downPayment || 0),
      financed,
      account.saleId,
    );
  }

  const paidRow = database.prepare(`
    SELECT
      COALESCE(SUM(amount), 0) AS totalPaid
    FROM installment_payments
    WHERE account_id = ?
      AND is_down_payment = 0
  `).get(accountId);

  const totalPaid =
    Number(
      Number(paidRow.totalPaid || 0).toFixed(2),
    );

  if (totalPaid > financed + 0.009) {
    throw new Error(
      "Corrected installment payments exceed the financed amount.",
    );
  }

  database.prepare(`
    UPDATE installment_schedule
    SET
      paid_amount = 0,
      updated_at = CURRENT_TIMESTAMP
    WHERE account_id = ?
  `).run(accountId);

  let remaining = totalPaid;

  const schedule = database.prepare(`
    SELECT
      id,
      amount
    FROM installment_schedule
    WHERE account_id = ?
    ORDER BY installment_number
  `).all(accountId);

  const applyPayment = database.prepare(`
    UPDATE installment_schedule
    SET
      paid_amount = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `);

  for (const row of schedule) {
    if (remaining <= 0.009) {
      break;
    }

    const applied =
      Math.min(
        remaining,
        Number(row.amount || 0),
      );

    applyPayment.run(
      Number(applied.toFixed(2)),
      row.id,
    );

    remaining =
      Number((remaining - applied).toFixed(2));
  }

  const outstanding =
    Math.max(
      0,
      Number((financed - totalPaid).toFixed(2)),
    );

  database.prepare(`
    UPDATE installment_accounts
    SET
      outstanding_balance = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(
    outstanding,
    accountId,
  );

  refreshStatus(
    database,
    accountId,
  );

  syncInstallmentSalePayments(
    database,
    accountId,
  );

  return get(accountId);
}

function dateKey() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("");
}

function today() {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function parseDate(value) {
  const clean = text(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) {
    throw new Error("Select a valid due date.");
  }
  const date = new Date(`${clean}T12:00:00`);
  if (Number.isNaN(date.getTime())) {
    throw new Error("Select a valid due date.");
  }
  return date;
}

function dateOnly(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function addPeriod(date, frequency, index) {
  if (frequency === "weekly") {
    const next = new Date(date);
    next.setDate(
      next.getDate() +
      index * 7,
    );
    return next;
  }

  const sourceDay =
    date.getDate();

  const targetMonth =
    date.getMonth() + index;

  const targetYear =
    date.getFullYear() +
    Math.floor(targetMonth / 12);

  const normalizedMonth =
    (
      targetMonth % 12 +
      12
    ) % 12;

  const lastDay =
    new Date(
      targetYear,
      normalizedMonth + 1,
      0,
    ).getDate();

  return new Date(
    targetYear,
    normalizedMonth,
    Math.min(
      sourceDay,
      lastDay,
    ),
    12,
    0,
    0,
  );
}

function nextNumber(database, table, column, prefix) {
  const latest = database.prepare(`
    SELECT ${column} AS value
    FROM ${table}
    WHERE ${column} LIKE ?
    ORDER BY id DESC
    LIMIT 1
  `).get(`${prefix}%`);

  let sequence = latest
    ? (Number(latest.value.slice(prefix.length)) || 0) + 1
    : 1;

  while (sequence < 10000) {
    const value = `${prefix}${String(sequence).padStart(4, "0")}`;
    const duplicate = database.prepare(`
      SELECT id FROM ${table} WHERE ${column} = ? LIMIT 1
    `).get(value);
    if (!duplicate) return value;
    sequence += 1;
  }

  throw new Error("Unable to generate account number.");
}

function refreshStatus(database, accountId) {
  database.prepare(`
    UPDATE installment_schedule
    SET
      status = CASE
        WHEN paid_amount >= amount THEN 'paid'
        WHEN due_date < date('now', 'localtime') THEN 'overdue'
        WHEN paid_amount > 0 THEN 'partial'
        ELSE 'pending'
      END,
      paid_at = CASE
        WHEN paid_amount >= amount THEN COALESCE(paid_at, CURRENT_TIMESTAMP)
        ELSE NULL
      END,
      updated_at = CURRENT_TIMESTAMP
    WHERE account_id = ?
  `).run(accountId);

  const account = database.prepare(`
    SELECT outstanding_balance AS outstandingBalance
    FROM installment_accounts
    WHERE id = ?
  `).get(accountId);

  if (!account) return;

  const nextDue = database.prepare(`
    SELECT due_date AS dueDate
    FROM installment_schedule
    WHERE account_id = ? AND paid_amount < amount
    ORDER BY installment_number
    LIMIT 1
  `).get(accountId);

  const overdue = database.prepare(`
    SELECT COUNT(*) AS count
    FROM installment_schedule
    WHERE account_id = ?
      AND paid_amount < amount
      AND due_date < date('now', 'localtime')
  `).get(accountId);

  const status = Number(account.outstandingBalance) <= 0.009
    ? "completed"
    : overdue.count > 0
      ? "overdue"
      : "active";

  database.prepare(`
    UPDATE installment_accounts
    SET next_due_date = ?, status = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(nextDue?.dueDate || null, status, accountId);
}

function searchProducts(filters = {}) {
  const database = initializeDatabase();
  const search = text(filters.search);
  if (!search) return [];

  return database.prepare(`
    SELECT
      p.id,
      p.product_code AS productCode,
      p.barcode,
      p.name,
      p.model,
      p.variant,
      p.purchase_price AS purchasePrice,
      p.cash_sale_price AS cashSalePrice,
      p.installment_sale_price AS installmentSalePrice,
      p.stock_quantity AS stockQuantity,
      p.track_serials AS trackSerials,
      b.name AS brandName,
      c.name AS categoryName,
      (
        SELECT COUNT(*)
        FROM product_serials ps
        WHERE ps.product_id = p.id AND ps.status = 'available'
      ) AS availableSerialCount
    FROM products p
    LEFT JOIN brands b ON b.id = p.brand_id
    LEFT JOIN categories c ON c.id = p.category_id
    WHERE p.is_active = 1
      AND p.stock_quantity > 0
      AND (
        p.name LIKE @search
        OR p.product_code LIKE @search
        OR p.barcode LIKE @search
        OR p.model LIKE @search
        OR b.name LIKE @search
      )
    ORDER BY p.name COLLATE NOCASE
    LIMIT 50
  `).all({ search: `%${search}%` });
}

function getSerials(productId) {
  const database = initializeDatabase();
  const id = Number(productId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Invalid product selected.");
  }

  return database.prepare(`
    SELECT id, serial_number AS serialNumber
    FROM product_serials
    WHERE product_id = ? AND status = 'available'
    ORDER BY serial_number COLLATE NOCASE
  `).all(id);
}

function create(payload = {}) {
  const database = initializeDatabase();
  const customerName = text(payload.customerName);
  const customerPhone = text(payload.customerPhone);
  const customerCnic = text(payload.customerCnic);
  const customerAddress = text(payload.customerAddress);

  if (!customerName || !customerPhone || !customerCnic || !customerAddress) {
    throw new Error("Customer name, phone, CNIC and address are required.");
  }

  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    throw new Error("Add at least one product.");
  }

  const downPayment = Math.max(0, Number(payload.downPayment || 0));
  const count = whole(payload.installmentCount, "Installment count");
  const frequency = text(payload.frequency) || "monthly";
  if (!["weekly", "monthly"].includes(frequency)) {
    throw new Error("Select weekly or monthly frequency.");
  }

  const firstDueText = text(payload.firstDueDate);
  const firstDue = parseDate(firstDueText);
  const paymentMethod = text(payload.downPaymentMethod) || "cash";
  if (!["cash", "easypaisa", "jazzcash", "bank_transfer"].includes(paymentMethod)) {
    throw new Error("Select a valid down payment method.");
  }

  const downPaymentReference =
    downPayment > 0
      ? paymentReference(
          paymentMethod,
          payload.downPaymentBank,
          payload.downPaymentReference,
        )
      : nullable(
          payload.downPaymentReference,
        );

  const transaction = database.transaction(() => {
    const customerId = resolveCustomerIdForSale(
      database,
      customerName,
      customerPhone,
    );

    database.prepare(`
      UPDATE customers
      SET cnic = ?, address = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(customerCnic, customerAddress, customerId);

    const invoiceNumber = nextNumber(
      database,
      "sales",
      "invoice_number",
      `REI-${dateKey()}-`,
    );

    const accountNumber = nextNumber(
      database,
      "installment_accounts",
      "account_number",
      `INS-${dateKey()}-`,
    );

    const prepared = [];
    let totalPrice = 0;

    for (const raw of payload.items) {
      const productId = Number(raw.productId);
      const quantity = whole(raw.quantity, "Quantity");

      const product = database.prepare(`
        SELECT
          id,
          product_code AS productCode,
          name,
          purchase_price AS purchasePrice,
          cash_sale_price AS cashSalePrice,
          installment_sale_price AS installmentSalePrice,
          stock_quantity AS stockQuantity,
          track_serials AS trackSerials,
          is_active AS isActive
        FROM products
        WHERE id = ?
        LIMIT 1
      `).get(productId);

      if (!product || product.isActive !== 1) {
        throw new Error("One selected product is unavailable.");
      }

      if (product.stockQuantity < quantity) {
        throw new Error(`${product.name} has only ${product.stockQuantity} unit(s).`);
      }

      const unitPrice = positive(
        raw.unitPrice ?? product.installmentSalePrice ?? product.cashSalePrice,
        "Installment price",
      );

      const serialNumbers = Array.isArray(raw.serialNumbers)
        ? raw.serialNumbers.map(text).filter(Boolean)
        : [];

      if (product.trackSerials === 1 && serialNumbers.length !== quantity) {
        throw new Error(`Select ${quantity} serial/IMEI value(s) for ${product.name}.`);
      }

      totalPrice += unitPrice * quantity;
      prepared.push({ product, quantity, unitPrice, serialNumbers });
    }

    if (downPayment > totalPrice) {
      throw new Error("Down payment cannot exceed installment total.");
    }

    const financed = Number((totalPrice - downPayment).toFixed(2));
    const regularAmount = Number((financed / count).toFixed(2));

    const saleResult = database.prepare(`
      INSERT INTO sales (
        invoice_number, sale_type, customer_id,
        customer_name_snapshot, customer_phone_snapshot,
        subtotal, discount, grand_total, amount_received,
        change_due, balance_due, payment_method, status,
        notes, created_by
      )
      VALUES (?, 'installment', ?, ?, ?, ?, 0, ?, ?, 0, ?, 'installment',
        'completed', ?, ?)
    `).run(
      invoiceNumber,
      customerId,
      customerName,
      customerPhone,
      totalPrice,
      totalPrice,
      downPayment,
      financed,
      nullable(payload.notes),
      userId(),
    );

    const saleId = Number(saleResult.lastInsertRowid);

    const accountResult = database.prepare(`
      INSERT INTO installment_accounts (
        account_number, sale_id, customer_id,
        total_price, down_payment, financed_amount,
        installment_count, installment_amount, outstanding_balance,
        first_due_date, next_due_date, frequency, status,
        guarantor_name, guarantor_phone, guarantor_cnic,
        notes, created_by
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)
    `).run(
      accountNumber,
      saleId,
      customerId,
      totalPrice,
      downPayment,
      financed,
      count,
      regularAmount,
      financed,
      firstDueText,
      firstDueText,
      frequency,
      nullable(payload.guarantorName),
      nullable(payload.guarantorPhone),
      nullable(payload.guarantorCnic),
      nullable(payload.notes),
      userId(),
    );

    const accountId = Number(accountResult.lastInsertRowid);

    const insertItem = database.prepare(`
      INSERT INTO sale_items (
        sale_id, product_id, product_name_snapshot, product_code_snapshot,
        serial_id, serial_number_snapshot, quantity, unit_price,
        purchase_price_snapshot, discount, total
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)
    `);

    const findSerial = database.prepare(`
      SELECT id, serial_number AS serialNumber
      FROM product_serials
      WHERE product_id = ? AND serial_number = ? AND status = 'available'
      LIMIT 1
    `);

    const sellSerial = database.prepare(`
      UPDATE product_serials
      SET status = 'sold', updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);

    const updateStock = database.prepare(`
      UPDATE products
      SET stock_quantity = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);

    const movement = database.prepare(`
      INSERT INTO stock_movements (
        product_id, movement_type, quantity, previous_stock, new_stock,
        reference_type, reference_id, notes, created_by
      )
      VALUES (?, 'sale', ?, ?, ?, 'installment_sale', ?, ?, ?)
    `);

    for (const item of prepared) {
      const previousStock = database.prepare(`
        SELECT stock_quantity AS stockQuantity FROM products WHERE id = ?
      `).get(item.product.id).stockQuantity;

      const newStock = previousStock - item.quantity;

      if (item.product.trackSerials === 1) {
        for (const serialNumber of item.serialNumbers) {
          const serial = findSerial.get(item.product.id, serialNumber);
          if (!serial) {
            throw new Error(`Serial/IMEI "${serialNumber}" is unavailable.`);
          }

          insertItem.run(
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
          sellSerial.run(serial.id);
        }
      } else {
        insertItem.run(
          saleId,
          item.product.id,
          item.product.name,
          item.product.productCode,
          null,
          null,
          item.quantity,
          item.unitPrice,
          item.product.purchasePrice,
          item.unitPrice * item.quantity,
        );
      }

      updateStock.run(newStock, item.product.id);
      movement.run(
        item.product.id,
        item.quantity,
        previousStock,
        newStock,
        accountId,
        `${accountNumber} / ${invoiceNumber}`,
        userId(),
      );
    }

    if (downPayment > 0) {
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
        downPayment,
        paymentMethod,
        downPaymentReference,
        `Down payment for ${accountNumber}`,
        userId(),
      );

      database.prepare(`
        INSERT INTO installment_payments (
          account_id,
          amount,
          payment_method,
          reference_number,
          notes,
          is_down_payment,
          received_by
        )
        VALUES (
          ?,
          ?,
          ?,
          ?,
          'Initial down payment',
          1,
          ?
        )
      `).run(
        accountId,
        downPayment,
        paymentMethod,
        downPaymentReference,
        userId(),
      );
    }

    const insertSchedule = database.prepare(`
      INSERT INTO installment_schedule (
        account_id, installment_number, due_date,
        amount, paid_amount, status
      )
      VALUES (?, ?, ?, ?, 0, ?)
    `);

    let allocated = 0;
    for (let index = 0; index < count; index += 1) {
      const dueDate = dateOnly(addPeriod(firstDue, frequency, index));
      const amount = index === count - 1
        ? Number((financed - allocated).toFixed(2))
        : regularAmount;

      allocated = Number((allocated + amount).toFixed(2));
      insertSchedule.run(
        accountId,
        index + 1,
        dueDate,
        Math.max(0, amount),
        dueDate < today() ? "overdue" : "pending",
      );
    }

    refreshStatus(database, accountId);

    return {
      accountId,
      accountNumber,
      invoiceNumber,
      totalPrice,
      downPayment,
      financedAmount: financed,
      installmentAmount: regularAmount,
    };
  });

  return {
    success: true,
    ...transaction(),
    message: "Installment sale created successfully.",
  };
}

function list(filters = {}) {
  const database = initializeDatabase();
  const refreshIds = database.prepare(`
    SELECT id FROM installment_accounts
    WHERE status IN ('active', 'overdue')
  `).all();

  for (const row of refreshIds) {
    refreshStatus(database, row.id);
  }

  const search = text(filters.search);
  const status = text(filters.status) || "all";
  const conditions = [];
  const params = {};

  if (search) {
    conditions.push(`(
      ia.account_number LIKE @search
      OR s.invoice_number LIKE @search
      OR c.full_name LIKE @search
      OR c.phone LIKE @search
      OR c.cnic LIKE @search
      OR c.address LIKE @search
    )`);
    params.search = `%${search}%`;
  }

  if (["active", "overdue", "completed", "cancelled"].includes(status)) {
    conditions.push("ia.status = @status");
    params.status = status;
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  const accounts = database.prepare(`
    SELECT
      ia.id,
      ia.account_number AS accountNumber,
      ia.total_price AS totalPrice,
      ia.down_payment AS downPayment,
      ia.financed_amount AS financedAmount,
      ia.installment_count AS installmentCount,
      ia.installment_amount AS installmentAmount,
      ia.outstanding_balance AS outstandingBalance,
      ia.first_due_date AS firstDueDate,
      ia.next_due_date AS nextDueDate,
      ia.frequency,
      ia.status,
      ia.created_at AS createdAt,
      s.id AS saleId,
      s.invoice_number AS invoiceNumber,
      c.id AS customerId,
      c.full_name AS customerName,
      c.phone AS customerPhone,
      c.cnic AS customerCnic,
      c.address AS customerAddress,
      (
        SELECT GROUP_CONCAT(productName, ', ')
        FROM (
          SELECT DISTINCT si.product_name_snapshot AS productName
          FROM sale_items si
          WHERE si.sale_id = ia.sale_id
        )
      ) AS products,
      COALESCE((
        SELECT SUM(ip.amount)
        FROM installment_payments ip
        WHERE ip.account_id = ia.id AND ip.is_down_payment = 0
      ), 0) AS installmentPaid,
      COALESCE((
        SELECT COUNT(*)
        FROM installment_schedule sch
        WHERE sch.account_id = ia.id AND sch.paid_amount >= sch.amount
      ), 0) AS paidInstallments,
      COALESCE((
        SELECT MIN(sch.installment_number)
        FROM installment_schedule sch
        WHERE sch.account_id = ia.id
          AND sch.paid_amount < sch.amount
      ), 0) AS nextInstallmentNumber,
      COALESCE((
        SELECT MAX(sch.installment_number)
        FROM installment_schedule sch
        WHERE sch.account_id = ia.id
          AND sch.paid_amount >= sch.amount
      ), 0) AS lastPaidInstallmentNumber,
      COALESCE((
        SELECT COUNT(*)
        FROM installment_schedule sch
        WHERE sch.account_id = ia.id
          AND sch.paid_amount < sch.amount
          AND sch.due_date < date('now', 'localtime')
      ), 0) AS overdueInstallments
    FROM installment_accounts ia
    INNER JOIN sales s ON s.id = ia.sale_id
    INNER JOIN customers c ON c.id = ia.customer_id
    ${where}
    ORDER BY
      CASE ia.status WHEN 'overdue' THEN 0 WHEN 'active' THEN 1 ELSE 2 END,
      ia.next_due_date,
      ia.id DESC
    LIMIT 500
  `).all(params);

  const summary = database.prepare(`
    SELECT
      COUNT(*) AS totalAccounts,
      COALESCE(SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END), 0) AS activeAccounts,
      COALESCE(SUM(CASE WHEN status = 'overdue' THEN 1 ELSE 0 END), 0) AS overdueAccounts,
      COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END), 0) AS completedAccounts,
      COALESCE(SUM(CASE WHEN status IN ('active', 'overdue')
        THEN outstanding_balance ELSE 0 END), 0) AS outstandingBalance
    FROM installment_accounts
  `).get();

  const dues = database.prepare(`
    SELECT
      COALESCE(SUM(CASE
        WHEN due_date = date('now', 'localtime') AND paid_amount < amount
        THEN amount - paid_amount ELSE 0 END), 0) AS dueToday,
      COALESCE(SUM(CASE
        WHEN due_date < date('now', 'localtime') AND paid_amount < amount
        THEN amount - paid_amount ELSE 0 END), 0) AS overdueAmount
    FROM installment_schedule
  `).get();

  return { accounts, summary: { ...summary, ...dues } };
}

function get(accountId) {
  const database = initializeDatabase();
  const id = Number(accountId);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Invalid installment account.");
  }

  refreshStatus(database, id);

  const account = database.prepare(`
    SELECT
      ia.id,
      ia.account_number AS accountNumber,
      ia.total_price AS totalPrice,
      ia.down_payment AS downPayment,
      ia.financed_amount AS financedAmount,
      ia.installment_count AS installmentCount,
      ia.installment_amount AS installmentAmount,
      ia.outstanding_balance AS outstandingBalance,
      ia.first_due_date AS firstDueDate,
      ia.next_due_date AS nextDueDate,
      ia.frequency,
      ia.status,
      ia.guarantor_name AS guarantorName,
      ia.guarantor_phone AS guarantorPhone,
      ia.guarantor_cnic AS guarantorCnic,
      ia.notes,
      ia.created_at AS createdAt,
      s.id AS saleId,
      s.invoice_number AS invoiceNumber,
      c.id AS customerId,
      c.full_name AS customerName,
      c.phone AS customerPhone,
      c.cnic AS customerCnic,
      c.address AS customerAddress
    FROM installment_accounts ia
    INNER JOIN sales s ON s.id = ia.sale_id
    INNER JOIN customers c ON c.id = ia.customer_id
    WHERE ia.id = ?
    LIMIT 1
  `).get(id);

  if (!account) {
    throw new Error("Installment account was not found.");
  }

  const items = database.prepare(`
    SELECT
      product_id AS productId,
      product_name_snapshot AS productName,
      product_code_snapshot AS productCode,
      unit_price AS unitPrice,
      SUM(quantity) AS quantity,
      SUM(total) AS total,
      GROUP_CONCAT(
        CASE WHEN serial_number_snapshot IS NOT NULL
        THEN serial_number_snapshot END,
        ', '
      ) AS serialNumbers
    FROM sale_items
    WHERE sale_id = ?
    GROUP BY product_id, product_name_snapshot, product_code_snapshot, unit_price
    ORDER BY MIN(id)
  `).all(account.saleId);

  const schedule = database.prepare(`
    SELECT
      id,
      installment_number AS installmentNumber,
      due_date AS dueDate,
      amount,
      paid_amount AS paidAmount,
      status,
      paid_at AS paidAt
    FROM installment_schedule
    WHERE account_id = ?
    ORDER BY installment_number
  `).all(id);

  const payments = database.prepare(`
    SELECT
      ip.id,
      ip.amount,
      ip.payment_method AS paymentMethod,
      ip.reference_number AS referenceNumber,
      ip.notes,
      ip.is_down_payment AS isDownPayment,
      ip.created_at AS createdAt,
      u.full_name AS receivedBy
    FROM installment_payments ip
    LEFT JOIN users u ON u.id = ip.received_by
    WHERE ip.account_id = ?
    ORDER BY ip.id DESC
  `).all(id);

  return { account, items, schedule, payments };
}

function pay(payload = {}) {
  const database = initializeDatabase();
  const accountId = Number(payload.accountId);
  const amount = positive(payload.amount, "Payment amount");
  const method = text(payload.paymentMethod);

  if (!Number.isInteger(accountId) || accountId <= 0) {
    throw new Error("Invalid installment account.");
  }

  if (!["cash", "easypaisa", "jazzcash", "bank_transfer"].includes(method)) {
    throw new Error("Select a valid payment method.");
  }

  const referenceNumber =
    paymentReference(
      method,
      payload.bankName,
      payload.referenceNumber,
    );

  const transaction = database.transaction(() => {
    refreshStatus(database, accountId);

    const account = database.prepare(`
      SELECT id, account_number AS accountNumber, sale_id AS saleId,
        outstanding_balance AS outstandingBalance, status
      FROM installment_accounts
      WHERE id = ?
      LIMIT 1
    `).get(accountId);

    if (!account) throw new Error("Installment account was not found.");
    if (["completed", "cancelled"].includes(account.status)) {
      throw new Error("This account cannot receive another payment.");
    }
    if (amount > Number(account.outstandingBalance) + 0.009) {
      throw new Error(`Maximum payable amount is ${Number(account.outstandingBalance).toFixed(2)}.`);
    }

    const paymentResult = database.prepare(`
      INSERT INTO installment_payments (
        account_id, amount, payment_method, reference_number,
        notes, is_down_payment, received_by
      )
      VALUES (?, ?, ?, ?, ?, 0, ?)
    `).run(
      accountId,
      amount,
      method,
      referenceNumber,
      nullable(payload.notes),
      userId(),
    );

    const paymentId = Number(paymentResult.lastInsertRowid);

    database.prepare(`
      INSERT INTO sale_payments (
        sale_id, amount, payment_method, reference_number, notes, received_by
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      account.saleId,
      amount,
      method,
      referenceNumber,
      `Installment payment for ${account.accountNumber}`,
      userId(),
    );

    let remaining = amount;
    const rows = database.prepare(`
      SELECT id, amount, paid_amount AS paidAmount
      FROM installment_schedule
      WHERE account_id = ? AND paid_amount < amount
      ORDER BY installment_number
    `).all(accountId);

    const update = database.prepare(`
      UPDATE installment_schedule
      SET paid_amount = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);

    for (const row of rows) {
      if (remaining <= 0.009) break;
      const due = Number(row.amount) - Number(row.paidAmount);
      const applied = Math.min(remaining, due);
      update.run(Number((Number(row.paidAmount) + applied).toFixed(2)), row.id);
      remaining -= applied;
    }

    const outstanding = Math.max(
      0,
      Number((Number(account.outstandingBalance) - amount).toFixed(2)),
    );

    database.prepare(`
      UPDATE installment_accounts
      SET outstanding_balance = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(outstanding, accountId);

    refreshStatus(database, accountId);
    const details = get(accountId);

    return {
      paymentId,
      payment: details.payments.find((item) => item.id === paymentId),
      account: details.account,
    };
  });

  return {
    success: true,
    ...transaction(),
    message: "Payment added successfully.",
  };
}

function updatePayment(payload = {}) {
  const database = initializeDatabase();

  const paymentId =
    Number(payload.paymentId);

  if (
    !Number.isInteger(paymentId) ||
    paymentId <= 0
  ) {
    throw new Error(
      "Invalid installment payment.",
    );
  }

  const admin =
    verifyAdmin(
      database,
      payload.adminPassword,
    );

  const amount =
    positive(
      payload.amount,
      "Payment amount",
    );

  const method =
    text(payload.paymentMethod);

  if (
    ![
      "cash",
      "easypaisa",
      "jazzcash",
      "bank_transfer",
    ].includes(method)
  ) {
    throw new Error(
      "Select a valid payment method.",
    );
  }

  const referenceNumber =
    nullable(payload.referenceNumber);

  const notes =
    nullable(payload.notes);

  const transaction =
    database.transaction(() => {
      const existing =
        database.prepare(`
          SELECT
            ip.id,
            ip.account_id AS accountId,
            ip.amount,
            ip.payment_method AS paymentMethod,
            ip.reference_number AS referenceNumber,
            ip.notes,
            ip.is_down_payment AS isDownPayment,
            ip.created_at AS createdAt,
            ia.total_price AS totalPrice,
            ia.down_payment AS downPayment,
            ia.financed_amount AS financedAmount,
            ia.sale_id AS saleId,
            ia.account_number AS accountNumber
          FROM installment_payments ip
          INNER JOIN installment_accounts ia
            ON ia.id = ip.account_id
          WHERE ip.id = ?
          LIMIT 1
        `).get(paymentId);

      if (!existing) {
        throw new Error(
          "Installment payment was not found.",
        );
      }

      const before = {
        payment: {
          id: existing.id,
          amount: existing.amount,
          paymentMethod:
            existing.paymentMethod,
          referenceNumber:
            existing.referenceNumber,
          notes: existing.notes,
          isDownPayment:
            existing.isDownPayment,
        },
        account: {
          downPayment:
            existing.downPayment,
          financedAmount:
            existing.financedAmount,
        },
      };

      if (
        existing.isDownPayment &&
        amount >
          Number(existing.totalPrice || 0) +
            0.009
      ) {
        throw new Error(
          "Down payment cannot exceed the installment sale total.",
        );
      }

      database.prepare(`
        UPDATE installment_payments
        SET
          amount = ?,
          payment_method = ?,
          reference_number = ?,
          notes = ?
        WHERE id = ?
      `).run(
        Number(amount.toFixed(2)),
        method,
        referenceNumber,
        notes,
        paymentId,
      );

      if (existing.isDownPayment) {
        const financed =
          Number(
            (
              Number(existing.totalPrice || 0) -
              amount
            ).toFixed(2),
          );

        database.prepare(`
          UPDATE installment_accounts
          SET
            down_payment = ?,
            financed_amount = ?,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `).run(
          Number(amount.toFixed(2)),
          financed,
          existing.accountId,
        );
      }

      const details =
        rebuildInstallmentAccount(
          database,
          existing.accountId,
          {
            rebuildScheduleAmounts:
              Boolean(existing.isDownPayment),
          },
        );

      const updatedPayment =
        details.payments.find(
          (payment) =>
            Number(payment.id) === paymentId,
        ) || null;

      writeCorrectionAudit(
        database,
        {
          entityType:
            "installment_payment",
          entityId:
            paymentId,
          action:
            "admin_payment_correction",
          before,
          after: {
            payment: updatedPayment,
            account:
              details.account,
          },
          adminUserId:
            admin.id,
        },
      );

      return {
        paymentId,
        accountId:
          existing.accountId,
        details,
      };
    });

  return {
    success: true,
    ...transaction(),
    message:
      "Installment payment corrected. Account balance and dashboard totals will now use the corrected amount.",
  };
}

function dashboard() {
  const database = initializeDatabase();
  const ids = database.prepare(`
    SELECT id FROM installment_accounts
    WHERE status IN ('active', 'overdue')
  `).all();

  for (const row of ids) refreshStatus(database, row.id);

  const dueToday = database.prepare(`
    SELECT
      ia.id AS accountId,
      ia.account_number AS accountNumber,
      c.full_name AS customerName,
      c.phone AS customerPhone,
      sch.due_date AS dueDate,
      sch.amount - sch.paid_amount AS dueAmount,
      (
        SELECT GROUP_CONCAT(productName, ', ')
        FROM (
          SELECT DISTINCT si.product_name_snapshot AS productName
          FROM sale_items si
          WHERE si.sale_id = ia.sale_id
        )
      ) AS productName
    FROM installment_accounts ia
    INNER JOIN customers c ON c.id = ia.customer_id
    INNER JOIN installment_schedule sch ON sch.account_id = ia.id
    WHERE sch.due_date = date('now', 'localtime')
      AND sch.paid_amount < sch.amount
    ORDER BY c.full_name
    LIMIT 20
  `).all();

  const overdue = database.prepare(`
    SELECT
      ia.id AS accountId,
      ia.account_number AS accountNumber,
      c.full_name AS customerName,
      c.phone AS customerPhone,
      ia.next_due_date AS dueDate,
      ia.outstanding_balance AS outstandingBalance,
      COALESCE((
        SELECT SUM(amount - paid_amount)
        FROM installment_schedule sch
        WHERE sch.account_id = ia.id
          AND sch.due_date < date('now', 'localtime')
          AND sch.paid_amount < sch.amount
      ), 0) AS overdueAmount
    FROM installment_accounts ia
    INNER JOIN customers c ON c.id = ia.customer_id
    WHERE ia.status = 'overdue'
    ORDER BY ia.next_due_date
    LIMIT 20
  `).all();

  return { dueToday, overdue };
}

module.exports = {
  searchProducts,
  getSerials,
  create,
  list,
  get,
  pay,
  updatePayment,
  dashboard,
};
