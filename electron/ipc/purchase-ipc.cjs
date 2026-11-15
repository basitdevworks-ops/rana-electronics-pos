const {
  ipcMain,
} = require("electron");

const service =
  require("../services/purchase-service.cjs");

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
            : "Unexpected purchase error.",
      };
    }
  };
}

function registerPurchaseIpc() {
  const channels = [
    "suppliers:list",
    "suppliers:create",
    "suppliers:update",
    "suppliers:set-active",
    "suppliers:get",
    "suppliers:record-payment",
    "suppliers:add-amount",
    "purchases:search-products",
    "purchases:create",
    "purchases:list",
    "purchases:get",
  ];

  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    "suppliers:list",
    safeHandler(
      service.listSuppliers,
    ),
  );

  ipcMain.handle(
    "suppliers:create",
    safeHandler(
      service.createSupplier,
    ),
  );

  ipcMain.handle(
    "suppliers:update",
    safeHandler(
      service.updateSupplier,
    ),
  );

  ipcMain.handle(
    "suppliers:set-active",
    safeHandler(
      service.setSupplierActive,
    ),
  );

  ipcMain.handle(
    "suppliers:get",
    safeHandler(
      service.getSupplier,
    ),
  );
  ipcMain.handle(
    "suppliers:add-amount",
    safeHandler(
      service.addSupplierAmount,
    ),
  );


  ipcMain.handle(
    "suppliers:record-payment",
    safeHandler(
      service.recordSupplierPayment,
    ),
  );

  ipcMain.handle(
    "purchases:search-products",
    safeHandler(
      service.searchPurchaseProducts,
    ),
  );

  ipcMain.handle(
    "purchases:create",
    safeHandler(
      service.createPurchase,
    ),
  );

  ipcMain.handle(
    "purchases:list",
    safeHandler(
      service.listPurchases,
    ),
  );

  ipcMain.handle(
    "purchases:get",
    safeHandler(
      service.getPurchase,
    ),
  );
}

module.exports = {
  registerPurchaseIpc,
};
