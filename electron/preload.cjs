const {
  contextBridge,
  ipcRenderer,
} = require("electron");

contextBridge.exposeInMainWorld(
  "electronAPI",
  Object.freeze({
    isElectron: true,
    platform: process.platform,
    appName: "Rana Electronics POS",
    setup: Object.freeze({
      getStatus: () =>
        ipcRenderer.invoke(
          "setup:get-status",
        ),

      complete: (payload) =>
        ipcRenderer.invoke(
          "setup:complete",
          payload,
        ),
    }),

    auth: Object.freeze({
      login: (credentials) =>
        ipcRenderer.invoke(
          "auth:login",
          credentials,
        ),

      logout: () =>
        ipcRenderer.invoke(
          "auth:logout",
        ),

      getSession: () =>
        ipcRenderer.invoke(
          "auth:get-session",
        ),

      getRecoveryStatus: () =>
        ipcRenderer.invoke(
          "auth:get-recovery-status",
        ),

      forgotPassword: (payload) =>
        ipcRenderer.invoke(
          "auth:forgot-password",
          payload,
        ),
    }),

    products: Object.freeze({
      getMetadata: () =>
        ipcRenderer.invoke(
          "products:metadata",
        ),

      list: (filters) =>
        ipcRenderer.invoke(
          "products:list",
          filters,
        ),

      get: (productId) =>
        ipcRenderer.invoke(
          "products:get",
          productId,
        ),

      create: (product) =>
        ipcRenderer.invoke(
          "products:create",
          product,
        ),

      update: (product) =>
        ipcRenderer.invoke(
          "products:update",
          product,
        ),

      setActive: (
        productId,
        isActive,
      ) =>
        ipcRenderer.invoke(
          "products:set-active",
          productId,
          isActive,
        ),
    }),

    inventory: Object.freeze({
      list: (filters) =>
        ipcRenderer.invoke(
          "inventory:list",
          filters,
        ),

      getHistory: (productId) =>
        ipcRenderer.invoke(
          "inventory:history",
          productId,
        ),

      getSerials: (productId) =>
        ipcRenderer.invoke(
          "inventory:serials",
          productId,
        ),

      adjust: (adjustment) =>
        ipcRenderer.invoke(
          "inventory:adjust",
          adjustment,
        ),
    }),

    sales: Object.freeze({
      searchProducts: (filters) =>
        ipcRenderer.invoke(
          "sales:search-products",
          filters,
        ),

      getAvailableSerials: (productId) =>
        ipcRenderer.invoke(
          "sales:get-serials",
          productId,
        ),

      create: (sale) =>
        ipcRenderer.invoke(
          "sales:create",
          sale,
        ),

      list: (filters) =>
        ipcRenderer.invoke(
          "sales:list",
          filters,
        ),

      get: (saleId) =>
        ipcRenderer.invoke(
          "sales:get",
          saleId,
        ),

      update: (payload) =>
        ipcRenderer.invoke(
          "sales:update",
          payload,
        ),

      getReceiptPreview: (receipt) =>
        ipcRenderer.invoke(
          "sales:receipt-preview",
          receipt,
        ),

      saveReceiptPdf: (receipt) =>
        ipcRenderer.invoke(
          "sales:save-receipt-pdf",
          receipt,
        ),

      printReceipt: (receipt) =>
        ipcRenderer.invoke(
          "sales:print-receipt",
          receipt,
        ),
    }),

    customers: Object.freeze({
      list: (filters) =>
        ipcRenderer.invoke(
          "customers:list",
          filters,
        ),

      create: (customer) =>
        ipcRenderer.invoke(
          "customers:create",
          customer,
        ),

      update: (customer) =>
        ipcRenderer.invoke(
          "customers:update",
          customer,
        ),

      setActive: (
        customerId,
        isActive,
      ) =>
        ipcRenderer.invoke(
          "customers:set-active",
          customerId,
          isActive,
        ),

      get: (customerId) =>
        ipcRenderer.invoke(
          "customers:get",
          customerId,
        ),

      search: (query) =>
        ipcRenderer.invoke(
          "customers:search",
          query,
        ),
    }),

    returns: Object.freeze({
      getSale: (criteria) =>
        ipcRenderer.invoke(
          "returns:get-sale",
          criteria,
        ),

      create: (payload) =>
        ipcRenderer.invoke(
          "returns:create",
          payload,
        ),

      list: (filters) =>
        ipcRenderer.invoke(
          "returns:list",
          filters,
        ),

      listCredits: (filters) =>
        ipcRenderer.invoke(
          "returns:list-credits",
          filters,
        ),

      createExchangeSale: (payload) =>
        ipcRenderer.invoke(
          "returns:create-exchange-sale",
          payload,
        ),

      createDirectExchange: (payload) =>
        ipcRenderer.invoke(
          "returns:create-direct-exchange",
          payload,
        ),
    }),

    suppliers: Object.freeze({
      list: (filters) =>
        ipcRenderer.invoke(
          "suppliers:list",
          filters,
        ),

      create: (supplier) =>
        ipcRenderer.invoke(
          "suppliers:create",
          supplier,
        ),

      update: (supplier) =>
        ipcRenderer.invoke(
          "suppliers:update",
          supplier,
        ),

      setActive: (
        supplierId,
        isActive,
      ) =>
        ipcRenderer.invoke(
          "suppliers:set-active",
          supplierId,
          isActive,
        ),

      get: (supplierId) =>
        ipcRenderer.invoke(
          "suppliers:get",
          supplierId,
        ),

      addAmount: (payload) =>

        ipcRenderer.invoke(

          "suppliers:add-amount",

          payload,

        ),


      recordPayment: (payload) =>
        ipcRenderer.invoke(
          "suppliers:record-payment",
          payload,
        ),
    }),

    purchases: Object.freeze({
      searchProducts: (filters) =>
        ipcRenderer.invoke(
          "purchases:search-products",
          filters,
        ),

      create: (purchase) =>
        ipcRenderer.invoke(
          "purchases:create",
          purchase,
        ),

      list: (filters) =>
        ipcRenderer.invoke(
          "purchases:list",
          filters,
        ),

      get: (purchaseId) =>
        ipcRenderer.invoke(
          "purchases:get",
          purchaseId,
        ),
    }),

    expenses: Object.freeze({
      createSimple: (payload) =>
        ipcRenderer.invoke(
          "expenses:create-simple",
          payload,
        ),

      listSimple: (filters) =>
        ipcRenderer.invoke(
          "expenses:list-simple",
          filters,
        ),

      deleteSimple: (id) =>
        ipcRenderer.invoke(
          "expenses:delete-simple",
          id,
        ),
    }),

    reports: Object.freeze({
      get: (filters) =>
        ipcRenderer.invoke(
          "reports:get",
          filters,
        ),
    }),

    dashboard: Object.freeze({
      getOverview: () =>
        ipcRenderer.invoke(
          "dashboard:get-overview",
        ),
    }),

    settings: Object.freeze({
      get: () =>
        ipcRenderer.invoke(
          "settings:get",
        ),

      update: (payload) =>
        ipcRenderer.invoke(
          "settings:update",
          payload,
        ),
    }),

    backup: Object.freeze({
      getInfo: () =>
        ipcRenderer.invoke(
          "backup:get-info",
        ),

      create: (payload) =>
        ipcRenderer.invoke(
          "backup:create",
          payload,
        ),

      createQuick: () =>
        ipcRenderer.invoke(
          "backup:create-quick",
        ),

      restore: () =>
        ipcRenderer.invoke(
          "backup:restore",
        ),
    }),

    users: Object.freeze({
      getAccessStatus: () =>
        ipcRenderer.invoke(
          "users:get-access-status",
        ),

      unlock: (payload) =>
        ipcRenderer.invoke(
          "users:unlock",
          payload,
        ),

      list: () =>
        ipcRenderer.invoke(
          "users:list",
        ),

      updateAdminProfile: (payload) =>
        ipcRenderer.invoke(
          "users:update-admin-profile",
          payload,
        ),

      changeAdminPassword: (payload) =>
        ipcRenderer.invoke(
          "users:change-admin-password",
          payload,
        ),

      saveCashier: (payload) =>
        ipcRenderer.invoke(
          "users:save-cashier",
          payload,
        ),
    }),

    security: Object.freeze({
      getProfile: () =>
        ipcRenderer.invoke(
          "security:get-profile",
        ),

      updateProfile: (payload) =>
        ipcRenderer.invoke(
          "security:update-profile",
          payload,
        ),

      changePassword: (payload) =>
        ipcRenderer.invoke(
          "security:change-password",
          payload,
        ),

      getRecoveryStatus: () =>
        ipcRenderer.invoke(
          "security:get-recovery-status",
        ),

      setAdminCnic: (payload) =>
        ipcRenderer.invoke(
          "security:set-admin-cnic",
          payload,
        ),
    }),

    receipts: Object.freeze({
      getSamplePreview: (payload) =>
        ipcRenderer.invoke(
          "receipts:sample-preview",
          payload,
        ),

      printSample: (payload) =>
        ipcRenderer.invoke(
          "receipts:print-sample",
          payload,
        ),

      saveSamplePdf: (payload) =>
        ipcRenderer.invoke(
          "receipts:save-sample-pdf",
          payload,
        ),
    }),

    installments: Object.freeze({
      searchProducts: (filters) =>
        ipcRenderer.invoke(
          "installments:search-products",
          filters,
        ),

      getSerials: (productId) =>
        ipcRenderer.invoke(
          "installments:get-serials",
          productId,
        ),

      create: (payload) =>
        ipcRenderer.invoke(
          "installments:create",
          payload,
        ),

      list: (filters) =>
        ipcRenderer.invoke(
          "installments:list",
          filters,
        ),

      get: (accountId) =>
        ipcRenderer.invoke(
          "installments:get",
          accountId,
        ),

      recordPayment: (payload) =>
        ipcRenderer.invoke(
          "installments:record-payment",
          payload,
        ),

      updatePayment: (payload) =>
        ipcRenderer.invoke(
          "installments:update-payment",
          payload,
        ),

      getDashboard: () =>
        ipcRenderer.invoke(
          "installments:dashboard",
        ),

      getLateCustomersReportPreview: () =>
        ipcRenderer.invoke(
          "installments:late-report-preview",
        ),

      saveLateCustomersReportPdf: () =>
        ipcRenderer.invoke(
          "installments:late-report-save-pdf",
        ),

      printLateCustomersReport: () =>
        ipcRenderer.invoke(
          "installments:late-report-print",
        ),

      getAccountReceiptPreview: (accountId) =>
        ipcRenderer.invoke(
          "installments:account-receipt-preview",
          accountId,
        ),

      getPaymentReceiptPreview: (paymentId) =>
        ipcRenderer.invoke(
          "installments:payment-receipt-preview",
          paymentId,
        ),

      saveAccountReceiptPdf: (accountId) =>
        ipcRenderer.invoke(
          "installments:save-account-receipt-pdf",
          accountId,
        ),

      savePaymentReceiptPdf: (paymentId) =>
        ipcRenderer.invoke(
          "installments:save-payment-receipt-pdf",
          paymentId,
        ),

      printAccountReceipt: (accountId) =>
        ipcRenderer.invoke(
          "installments:print-account-receipt",
          accountId,
        ),

      printPaymentReceipt: (paymentId) =>
        ipcRenderer.invoke(
          "installments:print-payment-receipt",
          paymentId,
        ),
    }),
  }),
);


contextBridge.exposeInMainWorld(
  "ranaBackupAPI",
  Object.freeze({
    getStatus: () =>
      ipcRenderer.invoke(
        "cloud-backup:get-status",
      ),

    verifyAdmin: (payload) =>
      ipcRenderer.invoke(
        "cloud-backup:verify-admin",
        payload,
      ),

    configureAuto: (payload) =>
      ipcRenderer.invoke(
        "cloud-backup:configure-auto",
        payload,
      ),

    saveGoogleConfig: (payload) =>
      ipcRenderer.invoke(
        "cloud-backup:save-google-config",
        payload,
      ),

    connect: (payload) =>
      ipcRenderer.invoke(
        "cloud-backup:connect",
        payload,
      ),

    disconnect: (payload) =>
      ipcRenderer.invoke(
        "cloud-backup:disconnect",
        payload,
      ),

    backupNow: (payload) =>
      ipcRenderer.invoke(
        "cloud-backup:backup-now",
        payload,
      ),

    manualLocal: (payload) =>
      ipcRenderer.invoke(
        "cloud-backup:manual-local",
        payload,
      ),

    restoreLocal: (payload) =>
      ipcRenderer.invoke(
        "cloud-backup:restore-local",
        payload,
      ),

    listDrive: (payload) =>
      ipcRenderer.invoke(
        "cloud-backup:list-drive",
        payload,
      ),

    restoreDrive: (payload) =>
      ipcRenderer.invoke(
        "cloud-backup:restore-drive",
        payload,
      ),

    openLocalFolder: () =>
      ipcRenderer.invoke(
        "cloud-backup:open-local-folder",
      ),
  }),
);
