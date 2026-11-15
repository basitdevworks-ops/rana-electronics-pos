const {
  getSession,
} = require("../services/auth-service.cjs");

const PUBLIC_CHANNELS = new Set([
  "setup:get-status",
  "setup:complete",
  "auth:login",
  "auth:logout",
  "auth:get-session",
  "auth:forgot-password",
  "auth:get-recovery-status",
]);

const CASHIER_CHANNELS = new Set([
  ...PUBLIC_CHANNELS,

  "products:metadata",

  "sales:search-products",
  "sales:get-available-serials",
  "sales:create",
  "sales:receipt-preview",
  "sales:save-receipt-pdf",
  "sales:print-receipt",
]);

let installed = false;

function getAccessDecision(channel) {
  if (PUBLIC_CHANNELS.has(channel)) {
    return {
      allowed: true,
    };
  }

  const session = getSession();

  if (
    !session?.isAuthenticated ||
    !session?.user
  ) {
    return {
      allowed: false,
      message:
        "Your login session has expired. Please sign in again.",
    };
  }

  if (session.user.role === "admin") {
    return {
      allowed: true,
    };
  }

  if (
    session.user.role === "cashier" &&
    CASHIER_CHANNELS.has(channel)
  ) {
    return {
      allowed: true,
    };
  }

  return {
    allowed: false,
    message:
      "Access denied. Cashier accounts can only use Billing / POS.",
  };
}

function installIpcAccessGuard(ipcMain) {
  if (installed) {
    return;
  }

  installed = true;

  const originalHandle =
    ipcMain.handle.bind(ipcMain);

  ipcMain.handle = (
    channel,
    listener,
  ) =>
    originalHandle(
      channel,
      async (event, ...args) => {
        const decision =
          getAccessDecision(channel);

        if (!decision.allowed) {
          return {
            success: false,
            message: decision.message,
          };
        }

        return listener(
          event,
          ...args,
        );
      },
    );
}

module.exports = {
  installIpcAccessGuard,
};
