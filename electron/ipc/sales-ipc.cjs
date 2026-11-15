const {
  ipcMain,
} = require("electron");

const {
  searchSellableProducts,
  getAvailableSerials,
  createSale,
  listSales,
  getSale,
  updateSale,
} = require("../services/sales-service.cjs");

const {
  getSaleReceiptPreview,
  saveSaleReceiptPdf,
  printReceipt,
} = require("../services/receipt-service.cjs");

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
            : "Unexpected sales error.",
      };
    }
  };
}

function registerSalesIpc() {
  const channels = [
    "sales:search-products",
    "sales:get-serials",
    "sales:create",
    "sales:list",
    "sales:get",
    "sales:update",
    "sales:receipt-preview",
    "sales:save-receipt-pdf",
    "sales:print-receipt",
  ];

  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    "sales:search-products",
    safeHandler(
      searchSellableProducts,
    ),
  );

  ipcMain.handle(
    "sales:get-serials",
    safeHandler(
      getAvailableSerials,
    ),
  );

  ipcMain.handle(
    "sales:create",
    safeHandler(
      createSale,
    ),
  );

  ipcMain.handle(
    "sales:list",
    safeHandler(
      listSales,
    ),
  );

  ipcMain.handle(
    "sales:get",
    safeHandler(
      getSale,
    ),
  );

  ipcMain.handle(
    "sales:update",
    safeHandler(
      updateSale,
    ),
  );

  ipcMain.handle(
    "sales:receipt-preview",
    safeHandler(
      getSaleReceiptPreview,
    ),
  );

  ipcMain.handle(
    "sales:save-receipt-pdf",
    safeHandler(
      saveSaleReceiptPdf,
    ),
  );

  ipcMain.handle(
    "sales:print-receipt",
    safeHandler(
      printReceipt,
    ),
  );
}

module.exports = {
  registerSalesIpc,
};
