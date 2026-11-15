const {
  ipcMain,
} = require("electron");

const service =
  require("../services/receipt-service.cjs");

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
            : "Unexpected receipt error.",
      };
    }
  };
}

function registerReceiptIpc() {
  const channels = [
    "receipts:print-sample",
    "receipts:sample-preview",
    "receipts:save-sample-pdf",
  ];

  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    "receipts:print-sample",
    safeHandler(
      service.printSampleReceipt,
    ),
  );

  ipcMain.handle(
    "receipts:sample-preview",
    safeHandler(
      service.getSampleReceiptPreview,
    ),
  );

  ipcMain.handle(
    "receipts:save-sample-pdf",
    safeHandler(
      service.saveSampleReceiptPdf,
    ),
  );
}

module.exports = {
  registerReceiptIpc,
};
