const {
  ipcMain,
} = require("electron");

const service =
  require("../services/report-service.cjs");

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
            : "Unexpected report error.",
      };
    }
  };
}

function registerReportIpc() {
  ipcMain.removeHandler(
    "reports:get",
  );

  ipcMain.handle(
    "reports:get",
    safeHandler(
      service.getReport,
    ),
  );
}

module.exports = {
  registerReportIpc,
};
