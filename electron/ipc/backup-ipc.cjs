const {
  ipcMain,
} = require("electron");

const service =
  require("../services/backup-service.cjs");

function safeHandler(handler) {
  return async (_event, ...args) => {
    try {
      return {
        success: true,
        data: await handler(...args),
      };
    } catch (error) {
      return {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Unexpected backup error.",
      };
    }
  };
}

function registerBackupIpc() {
  const channels = [
    "backup:get-info",
    "backup:create",
    "backup:create-quick",
    "backup:restore",
  ];

  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    "backup:get-info",
    safeHandler(
      service.getBackupInfo,
    ),
  );

  ipcMain.handle(
    "backup:create",
    safeHandler(
      service.createBackup,
    ),
  );

  ipcMain.handle(
    "backup:create-quick",
    safeHandler(
      service.createQuickBackup,
    ),
  );

  ipcMain.handle(
    "backup:restore",
    safeHandler(
      service.restoreBackup,
    ),
  );
}

module.exports = {
  registerBackupIpc,
};
