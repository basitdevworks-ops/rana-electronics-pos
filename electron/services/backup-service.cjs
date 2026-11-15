const fs = require("node:fs");
const path = require("node:path");
const {
  app,
  dialog,
} = require("electron");

const {
  initializeDatabase,
  closeDatabase,
  getDatabasePath,
} = require("../database/database.cjs");

function pad(value) {
  return String(value).padStart(2, "0");
}

function timestamp() {
  const now = new Date();

  return [
    now.getFullYear(),
    pad(now.getMonth() + 1),
    pad(now.getDate()),
    "-",
    pad(now.getHours()),
    pad(now.getMinutes()),
    pad(now.getSeconds()),
  ].join("");
}

function formatBytes(bytes) {
  const value = Number(bytes || 0);

  if (value < 1024) {
    return `${value} B`;
  }

  if (value < 1024 * 1024) {
    return `${(value / 1024).toFixed(2)} KB`;
  }

  return `${(value / (1024 * 1024)).toFixed(2)} MB`;
}

function getSetting(database, key) {
  return database.prepare(`
    SELECT setting_value AS value
    FROM app_settings
    WHERE setting_key = ?
    LIMIT 1
  `).get(key)?.value || "";
}

function setSetting(database, key, value) {
  database.prepare(`
    INSERT INTO app_settings (
      setting_key,
      setting_value,
      updated_at
    )
    VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(setting_key)
    DO UPDATE SET
      setting_value = excluded.setting_value,
      updated_at = CURRENT_TIMESTAMP
  `).run(key, String(value ?? ""));
}

function getBackupInfo() {
  const database = initializeDatabase();
  const databasePath = getDatabasePath();
  const stats = fs.existsSync(databasePath)
    ? fs.statSync(databasePath)
    : null;

  return {
    databasePath,
    databaseSize: stats
      ? formatBytes(stats.size)
      : "0 B",
    lastBackupAt: getSetting(
      database,
      "last_backup_at",
    ),
    lastBackupPath: getSetting(
      database,
      "last_backup_path",
    ),
    defaultBackupDirectory:
      getSetting(
        database,
        "backup_directory",
      ) ||
      path.join(
        app.getPath("documents"),
        "Rana Electronics Backups",
      ),
  };
}

async function createBackup(payload = {}) {
  const database = initializeDatabase();

  let destination =
    typeof payload.destination === "string"
      ? payload.destination.trim()
      : "";

  if (!destination) {
    const defaultDirectory =
      getSetting(
        database,
        "backup_directory",
      ) ||
      path.join(
        app.getPath("documents"),
        "Rana Electronics Backups",
      );

    fs.mkdirSync(
      defaultDirectory,
      { recursive: true },
    );

    const result =
      await dialog.showSaveDialog({
        title: "Save Rana Electronics Backup",
        defaultPath: path.join(
          defaultDirectory,
          `rana-electronics-${timestamp()}.db`,
        ),
        filters: [
          {
            name: "Rana Electronics Database Backup",
            extensions: ["db"],
          },
        ],
      });

    if (result.canceled || !result.filePath) {
      return {
        success: false,
        cancelled: true,
        message: "Backup cancelled.",
      };
    }

    destination = result.filePath;
  }

  fs.mkdirSync(
    path.dirname(destination),
    { recursive: true },
  );

  await database.backup(destination);

  const stats = fs.statSync(destination);
  const backupAt = new Date().toISOString();

  setSetting(
    database,
    "last_backup_at",
    backupAt,
  );

  setSetting(
    database,
    "last_backup_path",
    destination,
  );

  setSetting(
    database,
    "backup_directory",
    path.dirname(destination),
  );

  return {
    success: true,
    path: destination,
    size: formatBytes(stats.size),
    backupAt,
    message: "Database backup created successfully.",
  };
}

async function createQuickBackup() {
  const database = initializeDatabase();

  const backupDirectory =
    getSetting(
      database,
      "backup_directory",
    ) ||
    path.join(
      app.getPath("documents"),
      "Rana Electronics Backups",
    );

  fs.mkdirSync(
    backupDirectory,
    { recursive: true },
  );

  const destination = path.join(
    backupDirectory,
    `rana-electronics-${timestamp()}.db`,
  );

  return createBackup({
    destination,
  });
}

function isSQLiteFile(filePath) {
  if (!fs.existsSync(filePath)) {
    return false;
  }

  const descriptor =
    fs.openSync(filePath, "r");

  try {
    const buffer =
      Buffer.alloc(16);

    fs.readSync(
      descriptor,
      buffer,
      0,
      16,
      0,
    );

    return buffer.toString(
      "utf8",
      0,
      15,
    ) === "SQLite format 3";
  } finally {
    fs.closeSync(descriptor);
  }
}

async function restoreBackup() {
  const result =
    await dialog.showOpenDialog({
      title: "Select Rana Electronics Backup",
      properties: ["openFile"],
      filters: [
        {
          name: "Rana Electronics Database Backup",
          extensions: ["db"],
        },
      ],
    });

  if (
    result.canceled ||
    !result.filePaths[0]
  ) {
    return {
      success: false,
      cancelled: true,
      message: "Restore cancelled.",
    };
  }

  const source =
    result.filePaths[0];

  if (!isSQLiteFile(source)) {
    throw new Error(
      "Selected file is not a valid SQLite database backup.",
    );
  }

  const currentDatabase =
    getDatabasePath();

  const safetyCopy =
    `${currentDatabase}.before-restore-${timestamp()}`;

  closeDatabase();

  if (fs.existsSync(currentDatabase)) {
    fs.copyFileSync(
      currentDatabase,
      safetyCopy,
    );
  }

  fs.copyFileSync(
    source,
    currentDatabase,
  );

  setTimeout(() => {
    app.relaunch();
    app.exit(0);
  }, 500);

  return {
    success: true,
    safetyCopy,
    message:
      "Backup restored. Application is restarting.",
  };
}

module.exports = {
  getBackupInfo,
  createBackup,
  createQuickBackup,
  restoreBackup,
};
