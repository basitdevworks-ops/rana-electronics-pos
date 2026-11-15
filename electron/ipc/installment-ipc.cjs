const {
  ipcMain,
} = require("electron");

const service =
  require("../services/installment-service.cjs");

const receiptService =
  require("../services/receipt-service.cjs");

function safe(handler) {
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
            : "Unexpected installment error.",
      };
    }
  };
}

function registerInstallmentIpc() {
  const channels = [
    "installments:search-products",
    "installments:get-serials",
    "installments:create",
    "installments:list",
    "installments:get",
    "installments:record-payment",
    "installments:update-payment",
    "installments:dashboard",
    "installments:late-report-preview",
    "installments:late-report-save-pdf",
    "installments:late-report-print",
    "installments:account-receipt-preview",
    "installments:payment-receipt-preview",
    "installments:save-account-receipt-pdf",
    "installments:save-payment-receipt-pdf",
    "installments:print-account-receipt",
    "installments:print-payment-receipt",
  ];

  for (const channel of channels) {
    ipcMain.removeHandler(channel);
  }

  ipcMain.handle(
    "installments:search-products",
    safe(service.searchProducts),
  );

  ipcMain.handle(
    "installments:get-serials",
    safe(service.getSerials),
  );

  ipcMain.handle(
    "installments:create",
    safe(service.create),
  );

  ipcMain.handle(
    "installments:list",
    safe(service.list),
  );

  ipcMain.handle(
    "installments:get",
    safe(service.get),
  );

  ipcMain.handle(
    "installments:record-payment",
    safe(service.pay),
  );

  ipcMain.handle(
    "installments:update-payment",
    safe(service.updatePayment),
  );

  ipcMain.handle(
    "installments:dashboard",
    safe(service.dashboard),
  );

  ipcMain.handle(
    "installments:late-report-preview",
    safe(
      receiptService
        .getLateCustomersReportPreview,
    ),
  );

  ipcMain.handle(
    "installments:late-report-save-pdf",
    safe(
      receiptService
        .saveLateCustomersReportPdf,
    ),
  );

  ipcMain.handle(
    "installments:late-report-print",
    safe(
      receiptService
        .printLateCustomersReport,
    ),
  );

  ipcMain.handle(
    "installments:account-receipt-preview",
    safe(
      receiptService
        .getInstallmentAccountReceiptPreview,
    ),
  );

  ipcMain.handle(
    "installments:payment-receipt-preview",
    safe(
      receiptService
        .getInstallmentPaymentReceiptPreview,
    ),
  );

  ipcMain.handle(
    "installments:save-account-receipt-pdf",
    safe(
      receiptService
        .saveInstallmentAccountReceiptPdf,
    ),
  );

  ipcMain.handle(
    "installments:save-payment-receipt-pdf",
    safe(
      receiptService
        .saveInstallmentPaymentReceiptPdf,
    ),
  );

  ipcMain.handle(
    "installments:print-account-receipt",
    safe(
      receiptService
        .printInstallmentAccountReceipt,
    ),
  );

  ipcMain.handle(
    "installments:print-payment-receipt",
    safe(
      receiptService
        .printInstallmentPaymentReceipt,
    ),
  );
}

module.exports = {
  registerInstallmentIpc,
};
