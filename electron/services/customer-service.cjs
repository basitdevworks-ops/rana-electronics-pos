const {
  initializeDatabase,
} = require("../database/database.cjs");

function cleanText(value) {
  return typeof value === "string"
    ? value.trim()
    : "";
}

function nullableText(value) {
  const cleaned = cleanText(value);
  return cleaned || null;
}

function normalizeStatus(value) {
  const status = cleanText(value);

  return ["active", "inactive", "all"].includes(status)
    ? status
    : "active";
}

function validatePhoneDuplicate(
  database,
  phone,
  excludedId = null,
) {
  if (!phone) {
    return;
  }

  const duplicate = excludedId
    ? database
        .prepare(`
          SELECT id
          FROM customers
          WHERE phone = ?
            AND id != ?
          LIMIT 1
        `)
        .get(phone, excludedId)
    : database
        .prepare(`
          SELECT id
          FROM customers
          WHERE phone = ?
          LIMIT 1
        `)
        .get(phone);

  if (duplicate) {
    throw new Error(
      "A customer with this phone number already exists.",
    );
  }
}

function resolveCustomerIdForSale(
  database,
  customerName,
  customerPhone,
) {
  const name =
    cleanText(customerName) ||
    "Walk-in Customer";

  const phone =
    nullableText(customerPhone);

  if (
    name.toLowerCase() === "walk-in customer" &&
    !phone
  ) {
    return null;
  }

  let customer = null;

  if (phone) {
    customer = database
      .prepare(`
        SELECT id
        FROM customers
        WHERE phone = ?
        LIMIT 1
      `)
      .get(phone);
  }

  if (!customer && name) {
    customer = database
      .prepare(`
        SELECT id
        FROM customers
        WHERE full_name = ?
        ORDER BY id DESC
        LIMIT 1
      `)
      .get(name);
  }

  if (customer) {
    database
      .prepare(`
        UPDATE customers
        SET
          full_name = ?,
          phone = COALESCE(?, phone),
          is_active = 1,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `)
      .run(
        name,
        phone,
        customer.id,
      );

    return customer.id;
  }

  const result = database
    .prepare(`
      INSERT INTO customers (
        full_name,
        phone,
        is_active
      )
      VALUES (?, ?, 1)
    `)
    .run(name, phone);

  return Number(result.lastInsertRowid);
}

function listCustomers(filters = {}) {
  const database = initializeDatabase();
  const search = cleanText(filters.search);
  const status = normalizeStatus(filters.status);

  const conditions = [];
  const parameters = {};

  if (search) {
    conditions.push(`
      (
        c.full_name LIKE @search
        OR c.phone LIKE @search
        OR c.cnic LIKE @search
        OR c.address LIKE @search
      )
    `);

    parameters.search = `%${search}%`;
  }

  if (status === "active") {
    conditions.push("c.is_active = 1");
  }

  if (status === "inactive") {
    conditions.push("c.is_active = 0");
  }

  const whereClause = conditions.length
    ? `WHERE ${conditions.join(" AND ")}`
    : "";

  const customers = database
    .prepare(`
      SELECT
        c.id,
        c.full_name AS fullName,
        c.phone,
        c.cnic,
        c.address,
        c.notes,
        c.is_active AS isActive,
        c.created_at AS createdAt,

        COALESCE(
          (
            SELECT COUNT(*)
            FROM sales s
            WHERE
              s.customer_id = c.id
              OR (
                s.customer_id IS NULL
                AND c.phone IS NOT NULL
                AND s.customer_phone_snapshot = c.phone
              )
          ),
          0
        ) AS totalSales,

        COALESCE(
          (
            SELECT SUM(s.grand_total)
            FROM sales s
            WHERE
              s.status != 'cancelled'
              AND (
                s.customer_id = c.id
                OR (
                  s.customer_id IS NULL
                  AND c.phone IS NOT NULL
                  AND s.customer_phone_snapshot = c.phone
                )
              )
          ),
          0
        ) AS totalSpent,

        COALESCE(
          (
            SELECT SUM(r.return_total)
            FROM returns r
            WHERE
              r.status = 'completed'
              AND (
                r.customer_id = c.id
                OR r.sale_id IN (
                  SELECT s2.id
                  FROM sales s2
                  WHERE
                    s2.customer_id = c.id
                    OR (
                      s2.customer_id IS NULL
                      AND c.phone IS NOT NULL
                      AND s2.customer_phone_snapshot = c.phone
                    )
                )
              )
          ),
          0
        ) AS totalReturned

      FROM customers c

      ${whereClause}

      ORDER BY
        c.is_active DESC,
        c.full_name COLLATE NOCASE
    `)
    .all(parameters);

  const summary = database
    .prepare(`
      SELECT
        COUNT(*) AS totalCustomers,

        COALESCE(
          SUM(
            CASE
              WHEN is_active = 1
              THEN 1
              ELSE 0
            END
          ),
          0
        ) AS activeCustomers,

        COALESCE(
          SUM(
            CASE
              WHEN is_active = 0
              THEN 1
              ELSE 0
            END
          ),
          0
        ) AS inactiveCustomers

      FROM customers
    `)
    .get();

  const valueSummary = database
    .prepare(`
      SELECT
        COALESCE(
          SUM(
            CASE
              WHEN status != 'cancelled'
              THEN grand_total
              ELSE 0
            END
          ),
          0
        ) AS customerSalesValue

      FROM sales
      WHERE
        customer_id IS NOT NULL
        OR customer_phone_snapshot IS NOT NULL
    `)
    .get();

  return {
    customers,
    summary: {
      ...summary,
      customerSalesValue:
        valueSummary.customerSalesValue || 0,
    },
  };
}

function createCustomer(payload = {}) {
  const database = initializeDatabase();
  const fullName = cleanText(payload.fullName);
  const phone = nullableText(payload.phone);

  if (!fullName) {
    throw new Error(
      "Customer name is required.",
    );
  }

  validatePhoneDuplicate(
    database,
    phone,
  );

  const result = database
    .prepare(`
      INSERT INTO customers (
        full_name,
        phone,
        cnic,
        address,
        notes,
        is_active
      )
      VALUES (?, ?, ?, ?, ?, 1)
    `)
    .run(
      fullName,
      phone,
      nullableText(payload.cnic),
      nullableText(payload.address),
      nullableText(payload.notes),
    );

  return {
    success: true,
    customerId:
      Number(result.lastInsertRowid),
    message:
      "Customer saved successfully.",
  };
}

function updateCustomer(payload = {}) {
  const database = initializeDatabase();
  const id = Number(payload.id);
  const fullName = cleanText(payload.fullName);
  const phone = nullableText(payload.phone);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(
      "Invalid customer selected.",
    );
  }

  if (!fullName) {
    throw new Error(
      "Customer name is required.",
    );
  }

  validatePhoneDuplicate(
    database,
    phone,
    id,
  );

  const result = database
    .prepare(`
      UPDATE customers
      SET
        full_name = ?,
        phone = ?,
        cnic = ?,
        address = ?,
        notes = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `)
    .run(
      fullName,
      phone,
      nullableText(payload.cnic),
      nullableText(payload.address),
      nullableText(payload.notes),
      id,
    );

  if (result.changes === 0) {
    throw new Error(
      "Customer was not found.",
    );
  }

  return {
    success: true,
    customerId: id,
    message:
      "Customer updated successfully.",
  };
}

function setCustomerActiveStatus(
  customerId,
  isActive,
) {
  const database = initializeDatabase();
  const id = Number(customerId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(
      "Invalid customer selected.",
    );
  }

  const result = database
    .prepare(`
      UPDATE customers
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
      "Customer was not found.",
    );
  }

  return {
    success: true,
    message: isActive
      ? "Customer activated successfully."
      : "Customer deactivated successfully.",
  };
}

function getCustomer(customerId) {
  const database = initializeDatabase();
  const id = Number(customerId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(
      "Invalid customer selected.",
    );
  }

  const customer = database
    .prepare(`
      SELECT
        id,
        full_name AS fullName,
        phone,
        cnic,
        address,
        notes,
        is_active AS isActive,
        created_at AS createdAt,
        updated_at AS updatedAt
      FROM customers
      WHERE id = ?
      LIMIT 1
    `)
    .get(id);

  if (!customer) {
    throw new Error(
      "Customer was not found.",
    );
  }

  const sales = database
    .prepare(`
      SELECT
        id,
        invoice_number AS invoiceNumber,
        grand_total AS grandTotal,
        payment_method AS paymentMethod,
        status,
        created_at AS createdAt
      FROM sales
      WHERE
        customer_id = @customerId
        OR (
          customer_id IS NULL
          AND @phone IS NOT NULL
          AND customer_phone_snapshot = @phone
        )
      ORDER BY id DESC
      LIMIT 200
    `)
    .all({
      customerId: id,
      phone: customer.phone,
    });

  const returns = database
    .prepare(`
      SELECT
        r.id,
        r.return_number AS returnNumber,
        r.return_type AS returnType,
        r.return_total AS returnTotal,
        r.refund_amount AS refundAmount,
        r.exchange_credit AS exchangeCredit,
        r.status,
        r.created_at AS createdAt,

        s.invoice_number AS invoiceNumber

      FROM returns r

      INNER JOIN sales s
        ON s.id = r.sale_id

      WHERE
        r.customer_id = @customerId
        OR (
          r.customer_id IS NULL
          AND @phone IS NOT NULL
          AND s.customer_phone_snapshot = @phone
        )

      ORDER BY r.id DESC
      LIMIT 200
    `)
    .all({
      customerId: id,
      phone: customer.phone,
    });

  const summary = {
    totalSales: sales.length,

    totalSpent: sales
      .filter(
        (sale) =>
          sale.status !== "cancelled",
      )
      .reduce(
        (sum, sale) =>
          sum + Number(sale.grandTotal || 0),
        0,
      ),

    totalReturns: returns.length,

    totalReturned: returns
      .filter(
        (record) =>
          record.status === "completed",
      )
      .reduce(
        (sum, record) =>
          sum + Number(record.returnTotal || 0),
        0,
      ),
  };

  return {
    customer,
    sales,
    returns,
    summary,
  };
}

function searchCustomers(query) {
  const database = initializeDatabase();
  const search = cleanText(query);

  if (!search) {
    return [];
  }

  return database
    .prepare(`
      SELECT
        id,
        full_name AS fullName,
        phone,
        cnic,
        address
      FROM customers
      WHERE is_active = 1
        AND (
          full_name LIKE @search
          OR phone LIKE @search
          OR cnic LIKE @search
        )
      ORDER BY full_name COLLATE NOCASE
      LIMIT 20
    `)
    .all({
      search: `%${search}%`,
    });
}

module.exports = {
  resolveCustomerIdForSale,
  listCustomers,
  createCustomer,
  updateCustomer,
  setCustomerActiveStatus,
  getCustomer,
  searchCustomers,
};
