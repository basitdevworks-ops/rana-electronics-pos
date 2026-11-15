const { app, BrowserWindow, ipcMain } = require("electron");
const path = require("node:path");

const {
  configureAppIdentity,
} = require("./config/app-identity.cjs");

const {
  initializeDatabase,
  closeDatabase,
} = require("./database/database.cjs");

const {
  registerAuthIpc,
} = require("./ipc/auth-ipc.cjs");

const {
  registerProductIpc,
} = require("./ipc/product-ipc.cjs");

const {
  registerInventoryIpc,
} = require("./ipc/inventory-ipc.cjs");

const {
  registerSalesIpc,
} = require("./ipc/sales-ipc.cjs");

const {
  registerCustomerIpc,
} = require("./ipc/customer-ipc.cjs");

const {
  registerReturnIpc,
} = require("./ipc/return-ipc.cjs");

const {
  registerPurchaseIpc,
} = require("./ipc/purchase-ipc.cjs");

const {
  registerExpenseIpc,
} = require("./ipc/expense-ipc.cjs");

const {
  registerReportIpc,
} = require("./ipc/report-ipc.cjs");

const {
  registerSettingsIpc,
} = require("./ipc/settings-ipc.cjs");

const {
  registerBackupIpc,
} = require("./ipc/backup-ipc.cjs");

const {
  registerUserIpc,
} = require("./ipc/user-ipc.cjs");

const {
  registerReceiptIpc,
} = require("./ipc/receipt-ipc.cjs");

const {
  registerDashboardIpc,
} = require("./ipc/dashboard-ipc.cjs");
const {
  registerSecurityIpc,
} = require("./ipc/security-ipc.cjs");

const {
  registerInstallmentIpc,
} = require("./ipc/installment-ipc.cjs");

const {
  installIpcAccessGuard,
} = require("./security/ipc-access-control.cjs");

const {
  registerCloudBackupIpc,
} = require("./ipc/cloud-backup-ipc.cjs");

const cloudBackupService = require(
  "./services/cloud-backup-service.cjs",
);


const {
  registerFirstTimeSetupIpc,
} = require("./ipc/first-time-setup-ipc.cjs");

configureAppIdentity();

const isDevelopment = !app.isPackaged;

function createMainWindow() {
  const mainWindow = new BrowserWindow({
    icon: path.join(__dirname, "..", "build", "rana-electronics.ico"),
    backgroundColor: "#010611",
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    title: "Rana Electronics POS",

    webPreferences: {
      preload: path.join(
        __dirname,
        "preload.cjs",
      ),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow.maximize();
    mainWindow.show();
  });

  if (isDevelopment) {
    mainWindow.loadURL(
      "http://localhost:5173",
    );
  } else {
    mainWindow.loadFile(
      path.join(
        __dirname,
        "../dist/index.html",
      ),
    );
  }

  mainWindow.webContents.setWindowOpenHandler(
    () => ({
      action: "deny",
    }),
  );
}

app.whenReady().then(() => {
  registerCloudBackupIpc();
  cloudBackupService.startScheduler();
  initializeDatabase();
  registerFirstTimeSetupIpc();
  installIpcAccessGuard(ipcMain);
  registerAuthIpc();
  registerProductIpc();
  registerInventoryIpc();
  registerSalesIpc();
  registerCustomerIpc();
  registerReturnIpc();
  registerPurchaseIpc();
  registerExpenseIpc();
  registerReportIpc();
  registerSettingsIpc();
  registerBackupIpc();
  registerUserIpc();
  registerReceiptIpc();
  registerDashboardIpc();
  registerSecurityIpc();
  registerInstallmentIpc();
  createMainWindow();

  app.on("activate", () => {
    if (
      BrowserWindow.getAllWindows().length === 0
    ) {
      createMainWindow();
    }
  });
});

app.on("before-quit", () => {
  cloudBackupService.stopScheduler();
  closeDatabase();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

