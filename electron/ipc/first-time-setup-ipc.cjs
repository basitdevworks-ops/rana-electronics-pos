const {
  ipcMain,
} = require("electron");

const {
  getFirstTimeSetupStatus,
  completeFirstTimeSetup,
} = require("../services/first-time-setup-service.cjs");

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
            : "Unable to complete first-time setup.",
      };
    }
  };
}

function registerFirstTimeSetupIpc() {
  const channels = [
    "setup:get-status",
    "setup:complete",
  ];

  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    "setup:get-status",
    safeHandler(getFirstTimeSetupStatus),
  );

  ipcMain.handle(
    "setup:complete",
    safeHandler(completeFirstTimeSetup),
  );
}

module.exports = {
  registerFirstTimeSetupIpc,
};
