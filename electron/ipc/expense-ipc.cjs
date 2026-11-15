const {
  ipcMain,
} = require("electron");

const {
  createExpense,
  listExpenses,
  deleteExpense,
} = require("../services/expense-service.cjs");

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
            : "Unable to process expense.",
      };
    }
  };
}

function registerExpenseIpc() {
  const channels = [
    "expenses:create-simple",
    "expenses:list-simple",
    "expenses:delete-simple",
  ];

  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    "expenses:create-simple",
    safeHandler(createExpense),
  );

  ipcMain.handle(
    "expenses:list-simple",
    safeHandler(listExpenses),
  );

  ipcMain.handle(
    "expenses:delete-simple",
    safeHandler(deleteExpense),
  );
}

module.exports = {
  registerExpenseIpc,
};
