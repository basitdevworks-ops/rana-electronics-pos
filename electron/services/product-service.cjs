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
    throw new Error(`${fieldName} must be zero or greater.`);
  }

  return number;
}

function nonNegativeInteger(value, fieldName) {
  const number = Number(value);

  if (
    !Number.isInteger(number) ||
    number < 0
  ) {
    throw new Error(
      `${fieldName} must be a whole number.`,
    );
  }

  return number;
}

function getCurrentUserId() {
  const session = getSession();
  return session?.user?.id ?? null;
}

function normalizeSerialNumbers(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  const serials = value
    .map((serial) => cleanText(serial))
    .filter(Boolean);

  const uniqueSerials = [
    ...new Set(
      serials.map((serial) => serial.toLowerCase()),
    ),
  ];

  if (uniqueSerials.length !== serials.length) {
    throw new Error(
      "Duplicate serial numbers or IMEI values are not allowed.",
    );
  }

  return serials;
}

function resolveCategoryId(database, categoryName) {
  const cleanedCategory = cleanText(categoryName);

  if (!cleanedCategory) {
    return null;
  }

  const existingCategory = database
    .prepare(`
      SELECT
        id,
        is_active AS isActive
      FROM categories
      WHERE name = ? COLLATE NOCASE
      LIMIT 1
    `)
    .get(cleanedCategory);

  if (existingCategory) {
    if (existingCategory.isActive !== 1) {
      database
        .prepare(`
          UPDATE categories
          SET
            is_active = 1,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `)
        .run(existingCategory.id);
    }

    return existingCategory.id;
  }

  const result = database
    .prepare(`
      INSERT INTO categories (
        name,
        is_active
      )
      VALUES (?, 1)
    `)
    .run(cleanedCategory);

  return Number(result.lastInsertRowid);
}

function resolveBrandId(database, brandName) {
  const cleanedBrand = cleanText(brandName);

  if (!cleanedBrand) {
    return null;
  }

  const existingBrand = database
    .prepare(`
      SELECT id
      FROM brands
      WHERE name = ?
      LIMIT 1
    `)
    .get(cleanedBrand);

  if (existingBrand) {
    return existingBrand.id;
  }

  const result = database
    .prepare(`
      INSERT INTO brands (
        name,
        is_active
      )
      VALUES (?, 1)
    `)
    .run(cleanedBrand);

  return Number(result.lastInsertRowid);
}

function formatDatabaseError(error) {
  const message =
    error instanceof Error
      ? error.message
      : String(error);

  if (
    message.includes("products.product_code")
  ) {
    return new Error(
      "This product code already exists.",
    );
  }

  if (message.includes("products.barcode")) {
    return new Error(
      "This barcode already belongs to another product.",
    );
  }

  if (
    message.includes(
      "product_serials.serial_number",
    )
  ) {
    return new Error(
      "One or more serial numbers already exist.",
    );
  }

  return error;
}

function getProductMetadata() {
  const database = initializeDatabase();

  const categories = database
    .prepare(`
      SELECT
        id,
        name
      FROM categories
      WHERE is_active = 1
      ORDER BY name COLLATE NOCASE
    `)
    .all();

  const brands = database
    .prepare(`
      SELECT
        id,
        name
      FROM brands
      WHERE is_active = 1
      ORDER BY name COLLATE NOCASE
    `)
    .all();

  return {
    categories,
    brands,
  };
}

function listProducts(filters = {}) {
  const database = initializeDatabase();

  const search = cleanText(filters.search);
  const categoryId = Number(filters.categoryId);
  const status = cleanText(filters.status);

  const conditions = [];
  const parameters = {};

  if (search) {
    conditions.push(`
      (
        p.name LIKE @search
        OR p.product_code LIKE @search
        OR p.barcode LIKE @search
        OR p.model LIKE @search
        OR b.name LIKE @search
      )
    `);

    parameters.search = `%${search}%`;
  }

  if (
    Number.isInteger(categoryId) &&
    categoryId > 0
  ) {
    conditions.push(
      "p.category_id = @categoryId",
    );

    parameters.categoryId = categoryId;
  }

  if (status === "active") {
    conditions.push("p.is_active = 1");
  }

  if (status === "inactive") {
    conditions.push("p.is_active = 0");
  }

  if (status === "low-stock") {
    conditions.push(`
      p.is_active = 1
      AND p.stock_quantity <= p.low_stock_limit
    `);
  }

  const whereClause = conditions.length
    ? `WHERE ${conditions.join(" AND ")}`
    : "";

  const products = database
    .prepare(`
      SELECT
        p.id,
        p.product_code AS productCode,
        p.barcode,
        p.name,
        p.model,
        p.variant,
        p.color,
        p.rack_location AS rackLocation,
        p.purchase_price AS purchasePrice,
        p.cash_sale_price AS cashSalePrice,
        p.installment_sale_price
          AS installmentSalePrice,
        p.stock_quantity AS stockQuantity,
        p.low_stock_limit AS lowStockLimit,
        p.track_serials AS trackSerials,
        p.warranty_duration
          AS warrantyDuration,
        p.notes,
        p.is_active AS isActive,
        p.created_at AS createdAt,
        p.updated_at AS updatedAt,

        c.id AS categoryId,
        c.name AS categoryName,

        b.id AS brandId,
        b.name AS brandName,

        CASE
          WHEN
            p.is_active = 1
            AND p.stock_quantity
              <= p.low_stock_limit
          THEN 1
          ELSE 0
        END AS isLowStock,

        (
          SELECT COUNT(*)
          FROM product_serials ps
          WHERE ps.product_id = p.id
            AND ps.status = 'available'
        ) AS availableSerials

      FROM products p

      LEFT JOIN categories c
        ON c.id = p.category_id

      LEFT JOIN brands b
        ON b.id = p.brand_id

      ${whereClause}

      ORDER BY
        p.is_active DESC,
        p.created_at DESC,
        p.name COLLATE NOCASE
    `)
    .all(parameters);

  const summary = database
    .prepare(`
      SELECT
        COUNT(*) AS totalProducts,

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
              WHEN
                is_active = 1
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
    `)
    .get();

  return {
    products,
    summary,
  };
}

function getProduct(productId) {
  const database = initializeDatabase();
  const id = Number(productId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Invalid product selected.");
  }

  const product = database
    .prepare(`
      SELECT
        p.id,
        p.product_code AS productCode,
        p.barcode,
        p.name,
        p.category_id AS categoryId,
        c.name AS categoryName,
        p.brand_id AS brandId,
        p.model,
        p.variant,
        p.color,
        p.rack_location AS rackLocation,
        p.purchase_price AS purchasePrice,
        p.cash_sale_price AS cashSalePrice,
        p.installment_sale_price
          AS installmentSalePrice,
        p.stock_quantity AS stockQuantity,
        p.low_stock_limit AS lowStockLimit,
        p.track_serials AS trackSerials,
        p.warranty_duration
          AS warrantyDuration,
        p.notes,
        p.is_active AS isActive,

        b.name AS brandName

      FROM products p

      LEFT JOIN categories c
        ON c.id = p.category_id

      LEFT JOIN brands b
        ON b.id = p.brand_id

      WHERE p.id = ?
      LIMIT 1
    `)
    .get(id);

  if (!product) {
    throw new Error("Product was not found.");
  }

  const serialNumbers = database
    .prepare(`
      SELECT serial_number AS serialNumber
      FROM product_serials
      WHERE product_id = ?
        AND status = 'available'
      ORDER BY serial_number COLLATE NOCASE
    `)
    .all(id)
    .map((row) => row.serialNumber);

  return {
    ...product,
    serialNumbers,
  };
}

function createProduct(payload = {}) {
  const database = initializeDatabase();

  const productCode = cleanText(
    payload.productCode,
  );

  const name = cleanText(payload.name);

  if (!productCode) {
    throw new Error("Product code is required.");
  }

  if (!name) {
    throw new Error("Product name is required.");
  }

  const openingStock = nonNegativeInteger(
    payload.openingStock,
    "Opening stock",
  );

  const trackSerials =
    payload.trackSerials === true ? 1 : 0;

  const serialNumbers =
    normalizeSerialNumbers(
      payload.serialNumbers,
    );

  if (
    trackSerials === 1 &&
    openingStock !== serialNumbers.length
  ) {
    throw new Error(
      "For serial-tracked products, the number of serials must match opening stock.",
    );
  }

  const transaction = database.transaction(
    () => {
      const categoryId = resolveCategoryId(
        database,
        payload.categoryName,
      );

      const brandId = resolveBrandId(
        database,
        payload.brandName,
      );

      const result = database
        .prepare(`
          INSERT INTO products (
            product_code,
            barcode,
            name,
            category_id,
            brand_id,
            model,
            variant,
            color,
            rack_location,
            purchase_price,
            cash_sale_price,
            installment_sale_price,
            stock_quantity,
            low_stock_limit,
            track_serials,
            warranty_duration,
            notes,
            is_active
          )
          VALUES (
            @productCode,
            @barcode,
            @name,
            @categoryId,
            @brandId,
            @model,
            @variant,
            @color,
            @rackLocation,
            @purchasePrice,
            @cashSalePrice,
            @installmentSalePrice,
            @openingStock,
            @lowStockLimit,
            @trackSerials,
            @warrantyDuration,
            @notes,
            1
          )
        `)
        .run({
          productCode,
          barcode: nullableText(
            payload.barcode,
          ),
          name,
          categoryId,
          brandId,
          model: nullableText(payload.model),
          variant: nullableText(
            payload.variant,
          ),
          color: nullableText(payload.color),
          rackLocation: nullableText(
            payload.rackLocation,
          ),
          purchasePrice: nonNegativeNumber(
            payload.purchasePrice,
            "Purchase price",
          ),
          cashSalePrice: nonNegativeNumber(
            payload.cashSalePrice,
            "Cash sale price",
          ),
          installmentSalePrice:
            nonNegativeNumber(
              payload.installmentSalePrice,
              "Installment sale price",
            ),
          openingStock,
          lowStockLimit: nonNegativeInteger(
            payload.lowStockLimit,
            "Low stock limit",
          ),
          trackSerials,
          warrantyDuration: nullableText(
            payload.warrantyDuration,
          ),
          notes: nullableText(payload.notes),
        });

      const productId = Number(
        result.lastInsertRowid,
      );

      if (serialNumbers.length > 0) {
        const insertSerial = database.prepare(`
          INSERT INTO product_serials (
            product_id,
            serial_number,
            status
          )
          VALUES (?, ?, 'available')
        `);

        for (const serialNumber of serialNumbers) {
          insertSerial.run(
            productId,
            serialNumber,
          );
        }
      }

      if (openingStock > 0) {
        database
          .prepare(`
            INSERT INTO stock_movements (
              product_id,
              movement_type,
              quantity,
              previous_stock,
              new_stock,
              notes,
              created_by
            )
            VALUES (
              ?,
              'opening',
              ?,
              0,
              ?,
              ?,
              ?
            )
          `)
          .run(
            productId,
            openingStock,
            openingStock,
            "Opening stock",
            getCurrentUserId(),
          );
      }

      return productId;
    },
  );

  try {
    const productId = transaction();

    return {
      success: true,
      productId,
      message: "Product saved successfully.",
    };
  } catch (error) {
    throw formatDatabaseError(error);
  }
}

function updateProduct(payload = {}) {
  const database = initializeDatabase();
  const productId = Number(payload.id);

  if (
    !Number.isInteger(productId) ||
    productId <= 0
  ) {
    throw new Error("Invalid product selected.");
  }

  const existingProduct = database
    .prepare(`
      SELECT
        id,
        stock_quantity AS stockQuantity,
        track_serials AS trackSerials
      FROM products
      WHERE id = ?
    `)
    .get(productId);

  if (!existingProduct) {
    throw new Error("Product was not found.");
  }

  const productCode = cleanText(
    payload.productCode,
  );

  const name = cleanText(payload.name);

  if (!productCode) {
    throw new Error("Product code is required.");
  }

  if (!name) {
    throw new Error("Product name is required.");
  }

  const newTrackSerials =
    payload.trackSerials === true ? 1 : 0;

  if (
    existingProduct.stockQuantity > 0 &&
    newTrackSerials !==
      existingProduct.trackSerials
  ) {
    throw new Error(
      "Serial tracking cannot be changed while the product has stock.",
    );
  }

  const transaction = database.transaction(
    () => {
      const categoryId = resolveCategoryId(
        database,
        payload.categoryName,
      );

      const brandId = resolveBrandId(
        database,
        payload.brandName,
      );

      database
        .prepare(`
          UPDATE products
          SET
            product_code = @productCode,
            barcode = @barcode,
            name = @name,
            category_id = @categoryId,
            brand_id = @brandId,
            model = @model,
            variant = @variant,
            color = @color,
            rack_location = @rackLocation,
            purchase_price = @purchasePrice,
            cash_sale_price = @cashSalePrice,
            installment_sale_price =
              @installmentSalePrice,
            low_stock_limit = @lowStockLimit,
            track_serials = @trackSerials,
            warranty_duration =
              @warrantyDuration,
            notes = @notes,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = @productId
        `)
        .run({
          productId,
          productCode,
          barcode: nullableText(
            payload.barcode,
          ),
          name,
          categoryId,
          brandId,
          model: nullableText(payload.model),
          variant: nullableText(
            payload.variant,
          ),
          color: nullableText(payload.color),
          rackLocation: nullableText(
            payload.rackLocation,
          ),
          purchasePrice: nonNegativeNumber(
            payload.purchasePrice,
            "Purchase price",
          ),
          cashSalePrice: nonNegativeNumber(
            payload.cashSalePrice,
            "Cash sale price",
          ),
          installmentSalePrice:
            nonNegativeNumber(
              payload.installmentSalePrice,
              "Installment sale price",
            ),
          lowStockLimit: nonNegativeInteger(
            payload.lowStockLimit,
            "Low stock limit",
          ),
          trackSerials: newTrackSerials,
          warrantyDuration: nullableText(
            payload.warrantyDuration,
          ),
          notes: nullableText(payload.notes),
        });
    },
  );

  try {
    transaction();

    return {
      success: true,
      productId,
      message: "Product updated successfully.",
    };
  } catch (error) {
    throw formatDatabaseError(error);
  }
}

function setProductActiveStatus(
  productId,
  isActive,
) {
  const database = initializeDatabase();
  const id = Number(productId);

  if (!Number.isInteger(id) || id <= 0) {
    throw new Error("Invalid product selected.");
  }

  const result = database
    .prepare(`
      UPDATE products
      SET
        is_active = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `)
    .run(isActive ? 1 : 0, id);

  if (result.changes === 0) {
    throw new Error("Product was not found.");
  }

  return {
    success: true,
    message: isActive
      ? "Product activated successfully."
      : "Product deactivated successfully.",
  };
}

module.exports = {
  getProductMetadata,
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  setProductActiveStatus,
};
