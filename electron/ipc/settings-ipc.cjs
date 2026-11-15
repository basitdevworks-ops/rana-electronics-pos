const {
  ipcMain,
} = require("electron");

const service =
  require("../services/settings-service.cjs");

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
            : "Unexpected settings error.",
      };
    }
  };
}

function registerSettingsIpc() {
  const channels = [
    "settings:get",
    "settings:update",
    "dashboard:get",
  ];

  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    "settings:get",
    safeHandler(
      service.getSettings,
    ),
  );

  ipcMain.handle(
    "settings:update",
    safeHandler(
      service.updateSettings,
    ),
  );

  ipcMain.handle(
    "dashboard:get",
    safeHandler(
      service.getDashboard,
    ),
  );
}

module.exports = {
  registerSettingsIpc,
};
