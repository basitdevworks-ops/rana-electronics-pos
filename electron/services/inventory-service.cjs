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

function getCurrentUserId() {
  return getSession()?.user?.id ?? null;
}

function positiveInteger(
  value,
  fieldName,
) {
  const parsed = Number(value);

  if (
    !Number.isInteger(parsed) ||
    parsed <= 0
  ) {
    throw new Error(
      `${fieldName} must be a whole number greater than zero.`,
    );
  }

  return parsed;
}

function normalizeSerialNumbers(value) {
  const values =
    Array.isArray(value)
      ? value
      : String(value || "")
          .split(/\r?\n|,/g);

  const serials = values
    .map((serial) =>
      cleanText(serial),
    )
    .filter(Boolean);

  const lowerCaseSerials =
    serials.map((serial) =>
      serial.toLowerCase(),
    );

  if (
    new Set(lowerCaseSerials).size !==
    lowerCaseSerials.length
  ) {
    throw new Error(
      "Duplicate serial or IMEI values are not allowed.",
    );
  }

  return serials;
}

function getUserNameExpression(database) {
  const table = database.prepare(`
    SELECT 1
    FROM sqlite_master
    WHERE type = 'table'
      AND name = 'users'
    LIMIT 1
  `).get();

  if (!table) {
    return {
      join: "",
      expression: "'System'",
    };
  }

  const columns = new Set(
    database
      .prepare(
        "PRAGMA table_info(users)",
      )
      .all()
      .map((column) => column.name),
  );

  const nameColumn =
    [
      "full_name",
      "name",
      "username",
    ].find((column) =>
      columns.has(column),
    );

  if (!nameColumn) {
    return {
      join: "",
      expression: "'System'",
    };
  }

  return {
    join: `
      LEFT JOIN users u
        ON u.id = sm.created_by
    `,
    expression:
      `COALESCE(u.${nameColumn}, 'System')`,
  };
}

function listInventory(filters = {}) {
  const database =
    initializeDatabase();

  const search =
    cleanText(filters.search);

  const status =
    cleanText(filters.status) ||
    "active";

  const requestedPage =
    Number(filters.page);

  const requestedPageSize =
    Number(filters.pageSize);

  const page =
    Number.isInteger(requestedPage) &&
    requestedPage > 0
      ? requestedPage
      : 1;

  const pageSize =
    [10, 25, 50, 100].includes(
      requestedPageSize,
    )
      ? requestedPageSize
      : 25;

  const conditions = [];
  const parameters = {};

  if (search) {
    conditions.push(`
      (
        p.name LIKE @search
        OR p.product_code LIKE @search
        OR COALESCE(p.barcode, '') LIKE @search
        OR COALESCE(p.model, '') LIKE @search
        OR COALESCE(b.name, '') LIKE @search
        OR COALESCE(c.name, '') LIKE @search
      )
    `);

    parameters.search =
      `%${search}%`;
  }

  if (status === "active") {
    conditions.push(
      "p.is_active = 1",
    );
  } else if (
    status === "low-stock"
  ) {
    conditions.push(`
      p.is_active = 1
      AND p.stock_quantity > 0
      AND p.stock_quantity
        <= p.low_stock_limit
    `);
  } else if (
    status === "out-of-stock"
  ) {
    conditions.push(`
      p.is_active = 1
      AND p.stock_quantity = 0
    `);
  } else if (
    status === "inactive"
  ) {
    conditions.push(
      "p.is_active = 0",
    );
  }

  const whereClause =
    conditions.length > 0
      ? `WHERE ${conditions.join(
          " AND ",
        )}`
      : "";

  const countRow =
    database.prepare(`
      SELECT COUNT(*) AS total
      FROM products p

      LEFT JOIN categories c
        ON c.id = p.category_id

      LEFT JOIN brands b
        ON b.id = p.brand_id

      ${whereClause}
    `).get(parameters);

  const totalRows =
    Number(countRow.total || 0);

  const totalPages =
    Math.max(
      1,
      Math.ceil(
        totalRows / pageSize,
      ),
    );

  const safePage =
    Math.min(page, totalPages);

  parameters.limit =
    pageSize;

  parameters.offset =
    (safePage - 1) *
    pageSize;

  const products =
    database.prepare(`
      SELECT
        p.id,
        p.product_code AS productCode,
        p.barcode,
        p.name,
        p.model,
        p.variant,
        p.stock_quantity
          AS currentStock,
        p.low_stock_limit
          AS lowStockLimit,
        p.purchase_price
          AS purchasePrice,
        p.track_serials
          AS trackSerials,
        p.is_active
          AS isActive,

        COALESCE(
          c.name,
          'Uncategorized'
        ) AS categoryName,

        COALESCE(
          b.name,
          'No brand'
        ) AS brandName,

        COALESCE(
          movement.openingStock,
          0
        ) AS openingStock,

        COALESCE(
          movement.stockAdded,
          0
        ) AS stockAdded,

        COALESCE(
          movement.stockRemoved,
          0
        ) AS stockRemoved,

        movement.lastMovementAt,

        (
          SELECT COUNT(*)
          FROM product_serials ps
          WHERE
            ps.product_id = p.id
            AND ps.status = 'available'
        ) AS availableSerials,

        COALESCE(
          (
            SELECT SUM(ri.quantity)
            FROM return_items ri
            INNER JOIN returns r
              ON r.id = ri.return_id
            WHERE
              ri.product_id = p.id
              AND ri.item_condition = 'damaged'
              AND r.status = 'completed'
          ),
          0
        ) AS damagedQuantity,

        COALESCE(
          (
            SELECT SUM(ri.quantity)
            FROM return_items ri
            INNER JOIN returns r
              ON r.id = ri.return_id
            WHERE
              ri.product_id = p.id
              AND ri.item_condition = 'warranty'
              AND r.status = 'completed'
          ),
          0
        ) AS warrantyQuantity,

        CASE
          WHEN p.stock_quantity = 0
          THEN 'out'

          WHEN p.stock_quantity
            <= p.low_stock_limit
          THEN 'low'

          ELSE 'good'
        END AS stockStatus

      FROM products p

      LEFT JOIN categories c
        ON c.id = p.category_id

      LEFT JOIN brands b
        ON b.id = p.brand_id

      LEFT JOIN (
        SELECT
          product_id,

          SUM(
            CASE
              WHEN movement_type =
                'opening'
              THEN quantity
              ELSE 0
            END
          ) AS openingStock,

          SUM(
            CASE
              WHEN movement_type IN (
                'purchase',
                'return',
                'adjustment_in'
              )
              THEN quantity
              ELSE 0
            END
          ) AS stockAdded,

          SUM(
            CASE
              WHEN movement_type IN (
                'sale',
                'adjustment_out',
                'damaged',
                'warranty'
              )
              THEN quantity
              ELSE 0
            END
          ) AS stockRemoved,

          MAX(created_at)
            AS lastMovementAt

        FROM stock_movements
        GROUP BY product_id
      ) movement
        ON movement.product_id =
          p.id

      ${whereClause}

      ORDER BY
        CASE
          WHEN p.stock_quantity = 0
          THEN 1

          WHEN p.stock_quantity
            <= p.low_stock_limit
          THEN 2

          ELSE 3
        END,

        p.name COLLATE NOCASE,
        p.id DESC

      LIMIT @limit
      OFFSET @offset
    `).all(parameters);

  const summary =
    database.prepare(`
      SELECT
        COUNT(
          CASE
            WHEN is_active = 1
            THEN 1
          END
        ) AS totalProducts,

        COALESCE(
          SUM(
            CASE
              WHEN is_active = 1
              THEN stock_quantity
              ELSE 0
            END
          ),
          0
        ) AS totalUnits,

        COALESCE(
          SUM(
            CASE
              WHEN is_active = 1
              THEN
                stock_quantity
                * purchase_price
              ELSE 0
            END
          ),
          0
        ) AS stockValue,

        COALESCE(
          SUM(
            CASE
              WHEN
                is_active = 1
                AND stock_quantity > 0
                AND stock_quantity
                  <= low_stock_limit
              THEN 1
              ELSE 0
            END
          ),
          0
        ) AS lowStockProducts,

        COALESCE(
          SUM(
            CASE
              WHEN
                is_active = 1
                AND stock_quantity = 0
              THEN 1
              ELSE 0
            END
          ),
          0
        ) AS outOfStockProducts

      FROM products
    `).get();

  return {
    products,

    summary: {
      totalProducts:
        Number(
          summary.totalProducts ||
          0,
        ),

      totalUnits:
        Number(
          summary.totalUnits ||
          0,
        ),

      stockValue:
        Number(
          summary.stockValue ||
          0,
        ),

      lowStockProducts:
        Number(
          summary.lowStockProducts ||
          0,
        ),

      outOfStockProducts:
        Number(
          summary.outOfStockProducts ||
          0,
        ),
    },

    pagination: {
      page: safePage,
      pageSize,
      totalRows,
      totalPages,
    },
  };
}

function getProductHistory(productId) {
  const database =
    initializeDatabase();

  const id =
    Number(productId);

  if (
    !Number.isInteger(id) ||
    id <= 0
  ) {
    throw new Error(
      "Invalid product selected.",
    );
  }

  const product =
    database.prepare(`
      SELECT
        id,
        product_code AS productCode,
        name,
        stock_quantity
          AS currentStock,
        track_serials
          AS trackSerials
      FROM products
      WHERE id = ?
      LIMIT 1
    `).get(id);

  if (!product) {
    throw new Error(
      "Product was not found.",
    );
  }

  const user =
    getUserNameExpression(database);

  const movements =
    database.prepare(`
      SELECT
        sm.id,
        sm.movement_type
          AS movementType,
        sm.quantity,
        sm.previous_stock
          AS previousStock,
        sm.new_stock
          AS newStock,
        sm.reference_type
          AS referenceType,
        sm.reference_id
          AS referenceId,
        sm.notes,
        sm.created_at
          AS createdAt,
        ${user.expression}
          AS userName

      FROM stock_movements sm

      ${user.join}

      WHERE sm.product_id = ?

      ORDER BY
        sm.created_at DESC,
        sm.id DESC

      LIMIT 100
    `).all(id);

  return {
    product,
    movements,
  };
}

function getAvailableSerials(productId) {
  const database =
    initializeDatabase();

  const id =
    Number(productId);

  if (
    !Number.isInteger(id) ||
    id <= 0
  ) {
    throw new Error(
      "Invalid product selected.",
    );
  }

  return database.prepare(`
    SELECT
      id,
      serial_number AS serialNumber
    FROM product_serials
    WHERE
      product_id = ?
      AND status = 'available'
    ORDER BY
      serial_number COLLATE NOCASE
  `).all(id);
}

function adjustStock(payload = {}) {
  const database =
    initializeDatabase();

  const productId =
    Number(payload.productId);

  if (
    !Number.isInteger(productId) ||
    productId <= 0
  ) {
    throw new Error(
      "Invalid product selected.",
    );
  }

  const direction =
    cleanText(payload.direction);

  if (
    ![
      "increase",
      "decrease",
    ].includes(direction)
  ) {
    throw new Error(
      "Select Increase Stock or Decrease Stock.",
    );
  }

  const notes =
    cleanText(payload.notes);

  const transaction =
    database.transaction(() => {
      const product =
        database.prepare(`
          SELECT
            id,
            name,
            stock_quantity
              AS currentStock,
            track_serials
              AS trackSerials
          FROM products
          WHERE id = ?
            AND is_active = 1
          LIMIT 1
        `).get(productId);

      if (!product) {
        throw new Error(
          "Active product was not found.",
        );
      }

      const serialNumbers =
        normalizeSerialNumbers(
          payload.serialNumbers,
        );

      let quantity = 0;

      if (product.trackSerials === 1) {
        quantity =
          serialNumbers.length;

        if (quantity === 0) {
          throw new Error(
            direction === "increase"
              ? "Enter the new serial or IMEI values."
              : "Select the serial or IMEI values being removed.",
          );
        }
      } else {
        quantity =
          positiveInteger(
            payload.quantity,
            "Quantity",
          );
      }

      if (
        direction === "decrease" &&
        quantity >
          product.currentStock
      ) {
        throw new Error(
          `Only ${product.currentStock} unit(s) are currently available.`,
        );
      }

      if (product.trackSerials === 1) {
        if (direction === "increase") {
          const existingSerial =
            database.prepare(`
              SELECT serial_number
              FROM product_serials
              WHERE lower(serial_number)
                = lower(?)
              LIMIT 1
            `);

          for (
            const serialNumber
            of serialNumbers
          ) {
            if (
              existingSerial.get(
                serialNumber,
              )
            ) {
              throw new Error(
                `Serial or IMEI already exists: ${serialNumber}`,
              );
            }
          }

          const insertSerial =
            database.prepare(`
              INSERT INTO product_serials (
                product_id,
                serial_number,
                status,
                notes
              )
              VALUES (
                ?,
                ?,
                'available',
                ?
              )
            `);

          for (
            const serialNumber
            of serialNumbers
          ) {
            insertSerial.run(
              productId,
              serialNumber,
              notes ||
                "Manual stock increase",
            );
          }
        } else {
          const getAvailable =
            database.prepare(`
              SELECT id
              FROM product_serials
              WHERE
                product_id = ?
                AND lower(serial_number)
                  = lower(?)
                AND status = 'available'
              LIMIT 1
            `);

          const updateSerial =
            database.prepare(`
              UPDATE product_serials
              SET
                status = 'damaged',
                notes = ?,
                updated_at =
                  CURRENT_TIMESTAMP
              WHERE id = ?
            `);

          for (
            const serialNumber
            of serialNumbers
          ) {
            const serial =
              getAvailable.get(
                productId,
                serialNumber,
              );

            if (!serial) {
              throw new Error(
                `Available serial or IMEI was not found: ${serialNumber}`,
              );
            }

            updateSerial.run(
              notes ||
                "Removed through manual stock adjustment",
              serial.id,
            );
          }
        }
      }

      const previousStock =
        Number(
          product.currentStock ||
          0,
        );

      const newStock =
        direction === "increase"
          ? previousStock + quantity
          : previousStock - quantity;

      database.prepare(`
        UPDATE products
        SET
          stock_quantity = ?,
          updated_at =
            CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(
        newStock,
        productId,
      );

      database.prepare(`
        INSERT INTO stock_movements (
          product_id,
          movement_type,
          quantity,
          previous_stock,
          new_stock,
          reference_type,
          notes,
          created_by
        )
        VALUES (
          ?,
          ?,
          ?,
          ?,
          ?,
          'manual_adjustment',
          ?,
          ?
        )
      `).run(
        productId,
        direction === "increase"
          ? "adjustment_in"
          : "adjustment_out",
        quantity,
        previousStock,
        newStock,
        notes ||
          (
            direction === "increase"
              ? "Manual stock increase"
              : "Manual stock decrease"
          ),
        getCurrentUserId(),
      );

      return {
        productId,
        productName:
          product.name,
        previousStock,
        newStock,
        quantity,
        direction,
      };
    });

  const result =
    transaction();

  return {
    ...result,
    message:
      `${result.productName} stock updated from ${result.previousStock} to ${result.newStock}.`,
  };
}

module.exports = {
  listInventory,
  getProductHistory,
  getAvailableSerials,
  adjustStock,
};
