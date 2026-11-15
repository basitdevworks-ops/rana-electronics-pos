const {
  ipcMain,
} = require("electron");

const service = require(
  "../services/cloud-backup-service.cjs",
);

const CHANNELS = [
  "cloud-backup:get-status",
  "cloud-backup:verify-admin",
  "cloud-backup:configure-auto",
  "cloud-backup:save-google-config",
  "cloud-backup:connect",
  "cloud-backup:disconnect",
  "cloud-backup:backup-now",
  "cloud-backup:manual-local",
  "cloud-backup:restore-local",
  "cloud-backup:list-drive",
  "cloud-backup:restore-drive",
  "cloud-backup:open-local-folder",
];

function safe(handler) {
  return async (_event, payload = {}) => {
    try {
      return await handler(payload);
    } catch (error) {
      return {
        ok: false,
        message:
          error instanceof Error
            ? error.message
            : "Unexpected backup error.",
      };
    }
  };
}

function registerCloudBackupIpc() {
  for (const channel of CHANNELS) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    "cloud-backup:get-status",
    safe(service.getStatus),
  );

  ipcMain.handle(
    "cloud-backup:verify-admin",
    safe(service.verifyAdminCredentials),
  );

  ipcMain.handle(
    "cloud-backup:configure-auto",
    safe(service.configureAutomaticBackup),
  );

  ipcMain.handle(
    "cloud-backup:save-google-config",
    safe(service.saveGoogleConfiguration),
  );

  ipcMain.handle(
    "cloud-backup:connect",
    safe(service.connect),
  );

  ipcMain.handle(
    "cloud-backup:disconnect",
    safe(service.disconnect),
  );

  ipcMain.handle(
    "cloud-backup:backup-now",
    safe(service.backupNow),
  );

  ipcMain.handle(
    "cloud-backup:manual-local",
    safe(service.manualLocalBackup),
  );

  ipcMain.handle(
    "cloud-backup:restore-local",
    safe(service.restoreLocal),
  );

  ipcMain.handle(
    "cloud-backup:list-drive",
    safe(service.listDriveBackups),
  );

  ipcMain.handle(
    "cloud-backup:restore-drive",
    safe(service.restoreDrive),
  );

  ipcMain.handle(
    "cloud-backup:open-local-folder",
    safe(service.openLocalBackupFolder),
  );
}

module.exports = {
  registerCloudBackupIpc,
};
