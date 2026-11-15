const {
  ipcMain,
} = require("electron");

const {
  login,
  logout,
  getSession,
  getRecoveryStatus,
  forgotPassword,
} = require("../services/auth-service.cjs");

function safeHandler(handler) {
  return async (_event, ...args) => {
    try {
      return await handler(...args);
    } catch (error) {
      return {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Unexpected authentication error.",
      };
    }
  };
}

function registerAuthIpc() {
  const channels = [
    "auth:login",
    "auth:logout",
    "auth:get-session",
    "auth:get-recovery-status",
    "auth:forgot-password",
  ];

  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    "auth:login",
    safeHandler(login),
  );

  ipcMain.handle(
    "auth:logout",
    safeHandler(logout),
  );

  ipcMain.handle(
    "auth:get-session",
    safeHandler(getSession),
  );

  ipcMain.handle(
    "auth:get-recovery-status",
    safeHandler(
      getRecoveryStatus,
    ),
  );

  ipcMain.handle(
    "auth:forgot-password",
    safeHandler(
      forgotPassword,
    ),
  );
}

module.exports = {
  registerAuthIpc,
};
