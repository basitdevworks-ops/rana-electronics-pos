const {
  ipcMain,
} = require("electron");

const {
  listCustomers,
  createCustomer,
  updateCustomer,
  setCustomerActiveStatus,
  getCustomer,
  searchCustomers,
} = require("../services/customer-service.cjs");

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
            : "Unexpected customer error.",
      };
    }
  };
}

function registerCustomerIpc() {
  const channels = [
    "customers:list",
    "customers:create",
    "customers:update",
    "customers:set-active",
    "customers:get",
    "customers:search",
  ];

  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    "customers:list",
    safeHandler(listCustomers),
  );

  ipcMain.handle(
    "customers:create",
    safeHandler(createCustomer),
  );

  ipcMain.handle(
    "customers:update",
    safeHandler(updateCustomer),
  );

  ipcMain.handle(
    "customers:set-active",
    safeHandler(setCustomerActiveStatus),
  );

  ipcMain.handle(
    "customers:get",
    safeHandler(getCustomer),
  );

  ipcMain.handle(
    "customers:search",
    safeHandler(searchCustomers),
  );
}

module.exports = {
  registerCustomerIpc,
};
