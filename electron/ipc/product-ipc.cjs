const { ipcMain } = require("electron");

const {
  getProductMetadata,
  listProducts,
  getProduct,
  createProduct,
  updateProduct,
  setProductActiveStatus,
} = require("../services/product-service.cjs");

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
            : "Unexpected product error.",
      };
    }
  };
}

function registerProductIpc() {
  const channels = [
    "products:metadata",
    "products:list",
    "products:get",
    "products:create",
    "products:update",
    "products:set-active",
  ];

  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    "products:metadata",
    safeHandler(getProductMetadata),
  );

  ipcMain.handle(
    "products:list",
    safeHandler(listProducts),
  );

  ipcMain.handle(
    "products:get",
    safeHandler(getProduct),
  );

  ipcMain.handle(
    "products:create",
    safeHandler(createProduct),
  );

  ipcMain.handle(
    "products:update",
    safeHandler(updateProduct),
  );

  ipcMain.handle(
    "products:set-active",
    safeHandler(setProductActiveStatus),
  );
}

module.exports = {
  registerProductIpc,
};
