const {
  ipcMain,
} = require("electron");

const {
  getSaleForReturn,
  createReturn,
  listReturns,
  listExchangeCredits,
  createExchangeSale,
  createDirectExchange,
} = require("../services/return-service.cjs");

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
            : "Unable to process the return request.",
      };
    }
  };
}

function registerReturnIpc() {
  const channels = [
    "returns:get-sale",
    "returns:create",
    "returns:list",
    "returns:list-credits",
    "returns:create-exchange-sale",
    "returns:create-direct-exchange",
  ];

  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    "returns:get-sale",
    safeHandler(getSaleForReturn),
  );

  ipcMain.handle(
    "returns:create",
    safeHandler(createReturn),
  );

  ipcMain.handle(
    "returns:list",
    safeHandler(listReturns),
  );

  ipcMain.handle(
    "returns:list-credits",
    safeHandler(listExchangeCredits),
  );

  ipcMain.handle(
    "returns:create-exchange-sale",
    safeHandler(createExchangeSale),
  );

  ipcMain.handle(
    "returns:create-direct-exchange",
    safeHandler(createDirectExchange),
  );
}

module.exports = {
  registerReturnIpc,
};
