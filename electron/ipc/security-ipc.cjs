const {
  ipcMain,
} = require("electron");

const service =
  require("../services/security-service.cjs");

function safeHandler(handler) {
  return async (_event, ...args) => {
    try {
      return {
        success: true,
        data:
          await handler(...args),
      };
    } catch (error) {
      return {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Unexpected security error.",
      };
    }
  };
}

function registerSecurityIpc() {
  const channels = [
    "security:get-profile",
    "security:update-profile",
    "security:change-password",
    "security:get-recovery-status",
    "security:set-admin-cnic",
  ];

  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    "security:get-profile",
    safeHandler(
      service.getProfile,
    ),
  );

  ipcMain.handle(
    "security:update-profile",
    safeHandler(
      service.updateProfile,
    ),
  );

  ipcMain.handle(
    "security:change-password",
    safeHandler(
      service.changePassword,
    ),
  );

  ipcMain.handle(
    "security:get-recovery-status",
    safeHandler(
      service.getRecoveryStatus,
    ),
  );

  ipcMain.handle(
    "security:set-admin-cnic",
    safeHandler(
      service.setAdminCnic,
    ),
  );
}

module.exports = {
  registerSecurityIpc,
};
