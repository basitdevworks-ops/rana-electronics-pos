const {
  ipcMain,
} = require("electron");

const {
  listInventory,
  getProductHistory,
  getAvailableSerials,
  adjustStock,
} = require("../services/inventory-service.cjs");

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
            : "Unable to process inventory request.",
      };
    }
  };
}

function registerInventoryIpc() {
  const channels = [
    "inventory:list",
    "inventory:history",
    "inventory:serials",
    "inventory:adjust",
  ];

  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    "inventory:list",
    safeHandler(listInventory),
  );

  ipcMain.handle(
    "inventory:history",
    safeHandler(getProductHistory),
  );

  ipcMain.handle(
    "inventory:serials",
    safeHandler(getAvailableSerials),
  );

  ipcMain.handle(
    "inventory:adjust",
    safeHandler(adjustStock),
  );
}

module.exports = {
  registerInventoryIpc,
};
