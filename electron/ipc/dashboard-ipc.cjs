const {
  ipcMain,
} = require("electron");

const {
  getOverview,
} = require("../services/dashboard-service.cjs");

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
            : "Unable to load dashboard.",
      };
    }
  };
}

function registerDashboardIpc() {
  ipcMain.removeHandler(
    "dashboard:get-overview",
  );

  ipcMain.handle(
    "dashboard:get-overview",
    safeHandler(getOverview),
  );
}

module.exports = {
  registerDashboardIpc,
};
