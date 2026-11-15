const {
  ipcMain,
} = require("electron");

const service =
  require("../services/user-service.cjs");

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
            : "Unexpected user-management error.",
      };
    }
  };
}

function registerUserIpc() {
  const channels = [
    "users:get-access-status",
    "users:unlock",
    "users:list",
    "users:update-admin-profile",
    "users:change-admin-password",
    "users:save-cashier",
  ];

  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    "users:get-access-status",
    safeHandler(
      service.getAccessStatus,
    ),
  );

  ipcMain.handle(
    "users:unlock",
    safeHandler(
      service.unlockUserManagement,
    ),
  );

  ipcMain.handle(
    "users:list",
    safeHandler(
      service.listUsers,
    ),
  );

  ipcMain.handle(
    "users:update-admin-profile",
    safeHandler(
      service.updateAdminProfile,
    ),
  );

  ipcMain.handle(
    "users:change-admin-password",
    safeHandler(
      service.changeAdminPassword,
    ),
  );

  ipcMain.handle(
    "users:save-cashier",
    safeHandler(
      service.saveCashier,
    ),
  );
}

module.exports = {
  registerUserIpc,
};
