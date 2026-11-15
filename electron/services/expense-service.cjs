const {
  initializeDatabase,
} = require("../database/database.cjs");

const {
  getSession,
} = require("./auth-service.cjs");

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

function cleanText(value) {
  return typeof value === "string"
    ? value.trim()
    : "";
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

function getTableInfo(database, tableName) {
  if (!tableExists(database, tableName)) {
    return [];
  }

  return database
    .prepare(
      `PRAGMA table_info("${tableName}")`,
    )
    .all();
}

function getColumns(database, tableName) {
  return new Set(
    getTableInfo(
      database,
      tableName,
    ).map((column) => column.name),
  );
}

function addColumnIfMissing(
  database,
  tableName,
  columns,
  columnName,
  definition,
) {
  if (columns.has(columnName)) {
    return;
  }

  database.exec(`
    ALTER TABLE "${tableName}"
    ADD COLUMN "${columnName}" ${definition}
  `);

  columns.add(columnName);
}

function ensureExpenseCompatibility(database) {
  database.exec(`
    CREATE TABLE IF NOT EXISTS expense_categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      expense_number TEXT UNIQUE,
      expense_date TEXT NOT NULL,
      title TEXT,
      description TEXT,
      amount REAL NOT NULL DEFAULT 0,
      payment_method TEXT NOT NULL DEFAULT 'cash',
      category_id INTEGER,
      vendor TEXT,
      reference_number TEXT,
      notes TEXT,
      created_by INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (category_id)
        REFERENCES expense_categories(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL,
      FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON UPDATE CASCADE
        ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_expenses_date
      ON expenses(expense_date);

    CREATE INDEX IF NOT EXISTS idx_expenses_created
      ON expenses(created_at);
  `);

  const columns =
    getColumns(database, "expenses");

  addColumnIfMissing(
    database,
    "expenses",
    columns,
    "expense_number",
    "TEXT",
  );

  addColumnIfMissing(
    database,
    "expenses",
    columns,
    "expense_date",
    "TEXT",
  );

  addColumnIfMissing(
    database,
    "expenses",
    columns,
    "title",
    "TEXT",
  );

  addColumnIfMissing(
    database,
    "expenses",
    columns,
    "description",
    "TEXT",
  );

  addColumnIfMissing(
    database,
    "expenses",
    columns,
    "amount",
    "REAL NOT NULL DEFAULT 0",
  );

  addColumnIfMissing(
    database,
    "expenses",
    columns,
    "payment_method",
    "TEXT NOT NULL DEFAULT 'cash'",
  );

  addColumnIfMissing(
    database,
    "expenses",
    columns,
    "created_by",
    "INTEGER",
  );

  addColumnIfMissing(
    database,
    "expenses",
    columns,
    "created_at",
    "TEXT",
  );

  addColumnIfMissing(
    database,
    "expenses",
    columns,
    "updated_at",
    "TEXT",
  );

  database.prepare(`
    INSERT OR IGNORE INTO expense_categories (
      name,
      is_active
    )
    VALUES (
      'General',
      1
    )
  `).run();

  database.prepare(`
    UPDATE expenses
    SET
      expense_date =
        COALESCE(
          expense_date,
          date(created_at, 'localtime'),
          date('now', 'localtime')
        ),

      description =
        COALESCE(
          NULLIF(description, ''),
          NULLIF(title, ''),
          NULLIF(notes, ''),
          'Expense'
        ),

      title =
        COALESCE(
          NULLIF(title, ''),
          NULLIF(description, ''),
          'Expense'
        ),

      payment_method =
        COALESCE(
          NULLIF(payment_method, ''),
          'cash'
        ),

      created_at =
        COALESCE(
          created_at,
          CURRENT_TIMESTAMP
        ),

      updated_at =
        COALESCE(
          updated_at,
          CURRENT_TIMESTAMP
        )
  `).run();
}

function getCurrentUserId() {
  return getSession()?.user?.id ?? null;
}

function createExpense(payload = {}) {
  const database = initializeDatabase();

  ensureExpenseCompatibility(
    database,
  );

  const amount =
    Number(payload.amount);

  const description =
    cleanText(payload.description);

  if (
    !Number.isFinite(amount) ||
    amount <= 0
  ) {
    throw new Error(
      "Enter a valid expense amount greater than zero.",
    );
  }

  if (!description) {
    throw new Error(
      "Enter a short expense description.",
    );
  }

  const today =
    localDateString();

  const expenseNumber =
    `EXP-${today.replaceAll("-", "")}-${String(
      Date.now(),
    ).slice(-6)}`;

  const category =
    database.prepare(`
      SELECT id
      FROM expense_categories
      WHERE name = 'General'
      LIMIT 1
    `).get();

  const columns =
    getColumns(database, "expenses");

  const insertColumns = [];
  const placeholders = [];
  const values = [];

  function add(column, value) {
    if (!columns.has(column)) {
      return;
    }

    insertColumns.push(column);
    placeholders.push("?");
    values.push(value);
  }

  add(
    "expense_number",
    expenseNumber,
  );

  add(
    "expense_date",
    today,
  );

  add(
    "title",
    description,
  );

  add(
    "description",
    description,
  );

  add(
    "amount",
    amount,
  );

  add(
    "payment_method",
    "cash",
  );

  add(
    "category_id",
    category?.id ?? null,
  );

  add(
    "notes",
    description,
  );

  add(
    "created_by",
    getCurrentUserId(),
  );

  add(
    "created_at",
    new Date().toISOString(),
  );

  add(
    "updated_at",
    new Date().toISOString(),
  );

  const result = database.prepare(`
    INSERT INTO expenses (
      ${insertColumns.join(", ")}
    )
    VALUES (
      ${placeholders.join(", ")}
    )
  `).run(...values);

  return {
    id:
      Number(result.lastInsertRowid),
    expenseNumber,
    amount,
    description,
    expenseDate: today,
    message:
      "Expense added successfully. Dashboard cash will reduce automatically.",
  };
}

function toDateOnly(value) {
  if (!value) {
    return "";
  }

  const text = String(value);

  if (
    /^\d{4}-\d{2}-\d{2}$/.test(text)
  ) {
    return text;
  }

  const parsed = new Date(text);

  if (
    Number.isNaN(
      parsed.getTime(),
    )
  ) {
    return text.slice(0, 10);
  }

  return localDateString(parsed);
}

function getPeriodBounds(period) {
  const now = new Date();

  const today =
    localDateString(now);

  const weekStart =
    new Date(now);

  const day =
    weekStart.getDay();

  const difference =
    day === 0
      ? -6
      : 1 - day;

  weekStart.setDate(
    weekStart.getDate() +
      difference,
  );

  const monthStart =
    `${today.slice(0, 7)}-01`;

  const yearStart =
    `${today.slice(0, 4)}-01-01`;

  return {
    today: {
      start: today,
      end: today,
    },

    week: {
      start:
        localDateString(
          weekStart,
        ),
      end: today,
    },

    month: {
      start: monthStart,
      end: today,
    },

    year: {
      start: yearStart,
      end: today,
    },

    all: {
      start: null,
      end: null,
    },

    [period]: null,
  };
}

function isWithin(
  date,
  start,
  end,
) {
  if (!start && !end) {
    return true;
  }

  if (
    start &&
    date < start
  ) {
    return false;
  }

  if (
    end &&
    date > end
  ) {
    return false;
  }

  return true;
}

function listExpenses(filters = {}) {
  const database = initializeDatabase();

  ensureExpenseCompatibility(
    database,
  );

  const columns =
    getColumns(database, "expenses");

  const dateColumn =
    columns.has("expense_date")
      ? "expense_date"
      : "created_at";

  const descriptionExpression =
    [
      columns.has("description")
        ? "NULLIF(e.description, '')"
        : null,

      columns.has("title")
        ? "NULLIF(e.title, '')"
        : null,

      columns.has("notes")
        ? "NULLIF(e.notes, '')"
        : null,

      "'Expense'",
    ]
      .filter(Boolean)
      .join(", ");

  const rows = database.prepare(`
    SELECT
      e.id,

      ${
        columns.has("expense_number")
          ? `COALESCE(
              e.expense_number,
              'EXP-' || e.id
            )`
          : `'EXP-' || e.id`
      } AS expenseNumber,

      ${
        dateColumn === "expense_date"
          ? `COALESCE(
              e.expense_date,
              date(e.created_at, 'localtime')
            )`
          : `date(
              e.created_at,
              'localtime'
            )`
      } AS expenseDate,

      COALESCE(
        ${descriptionExpression}
      ) AS description,

      COALESCE(e.amount, 0)
        AS amount,

      ${
        columns.has("payment_method")
          ? `COALESCE(
              e.payment_method,
              'cash'
            )`
          : "'cash'"
      } AS paymentMethod,

      ${
        columns.has("created_at")
          ? "e.created_at"
          : "NULL"
      } AS createdAt

    FROM expenses e
    ORDER BY
      date(expenseDate) DESC,
      e.id DESC
  `).all().map((row) => ({
    ...row,
    amount:
      Number(row.amount || 0),
    expenseDate:
      toDateOnly(
        row.expenseDate ||
        row.createdAt,
      ),
  }));

  const today =
    localDateString();

  const bounds =
    getPeriodBounds();

  const totals = {
    today: 0,
    week: 0,
    month: 0,
    year: 0,
    all: 0,
  };

  for (const row of rows) {
    totals.all += row.amount;

    for (const key of [
      "today",
      "week",
      "month",
      "year",
    ]) {
      if (
        isWithin(
          row.expenseDate,
          bounds[key].start,
          bounds[key].end,
        )
      ) {
        totals[key] += row.amount;
      }
    }
  }

  const period =
    [
      "today",
      "week",
      "month",
      "year",
      "all",
      "custom",
    ].includes(filters.period)
      ? filters.period
      : "month";

  let filteredRows = rows;

  if (period === "custom") {
    const startDate =
      cleanText(
        filters.startDate,
      );

    const endDate =
      cleanText(
        filters.endDate,
      );

    filteredRows =
      rows.filter((row) =>
        isWithin(
          row.expenseDate,
          startDate || null,
          endDate || null,
        ),
      );
  } else if (
    period !== "all"
  ) {
    filteredRows =
      rows.filter((row) =>
        isWithin(
          row.expenseDate,
          bounds[period].start,
          bounds[period].end,
        ),
      );
  }

  const filteredTotal =
    filteredRows.reduce(
      (sum, row) =>
        sum + row.amount,
      0,
    );

  return {
    period,
    today,
    rows:
      filteredRows,
    filteredTotal,
    totals,
    count:
      filteredRows.length,
  };
}

function deleteExpense(id) {
  const database = initializeDatabase();

  ensureExpenseCompatibility(
    database,
  );

  const expenseId = Number(id);

  if (
    !Number.isInteger(expenseId) ||
    expenseId <= 0
  ) {
    throw new Error(
      "Invalid expense entry.",
    );
  }

  const result =
    database.prepare(`
      DELETE FROM expenses
      WHERE id = ?
    `).run(expenseId);

  if (result.changes === 0) {
    throw new Error(
      "Expense entry was not found.",
    );
  }

  return {
    success: true,
    message:
      "Expense deleted. Dashboard cash will update on refresh.",
  };
}

module.exports = {
  createExpense,
  listExpenses,
  deleteExpense,
};
