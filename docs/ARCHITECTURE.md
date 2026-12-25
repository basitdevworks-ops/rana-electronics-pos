# Architecture

## Overview

Rana Electronics POS is a local Windows desktop application. React renders the interface, Electron's main process performs privileged operations, and `better-sqlite3` provides an embedded SQLite database. Google services are used for optional authorization and Drive backups; the application has no separate business API server in the current source.

```mermaid
flowchart LR
    R[React renderer] --> P[Preload electronAPI bridge]
    P -->|IPC invoke| I[Electron IPC handlers]
    I --> S[Business and backup services]
    S --> D[(Local SQLite database)]
    S --> F[Local backup files and settings]
    S --> W[Electron print and PDF windows]
    S -->|OAuth and Drive requests| G[Google services]
    S -->|Open authorization URL| B[System browser]
    B -->|Authorization callback| L[Loopback HTTP listener]
    L --> S
```

The diagram shows functional connections. Authorization differs by handler registration and service; it is not a uniform layer between IPC and all services.

## Renderer and main process

[index.html](../index.html) loads [src/main.jsx](../src/main.jsx), which mounts React in Strict Mode and wraps the application in the startup splash component. [src/App.jsx](../src/App.jsx) coordinates First-Time Setup, login, session retrieval, page selection and navigation context. Pages and shared components render forms, records, reports and receipt previews. Cashier page selection is restricted to Billing/POS in the renderer.

[electron/main.cjs](../electron/main.cjs) configures the application identity and creates the main window. The window uses context isolation, disables Node integration and enables the sandbox. Development mode loads `http://localhost:5173`; packaged mode loads `dist/index.html`. New-window requests from the main window are denied.

At application readiness, the main process registers cloud-backup handlers, starts their scheduler, initializes the database, registers first-time setup handlers, installs the IPC access guard, and registers the remaining handlers before creating the window. On shutdown it stops the scheduler and closes the shared database connection.

## Preload and IPC communication

[electron/preload.cjs](../electron/preload.cjs) exposes a frozen `window.electronAPI` object through `contextBridge`. Its domain methods call named channels using `ipcRenderer.invoke`. Renderer code does not directly import the database or Node filesystem modules.

Modules in `electron/ipc/` register handlers with `ipcMain.handle` and delegate to services in `electron/services/`. Their wrappers convert failures into response objects. Most domain handlers return a `success` field, whereas cloud-backup handlers use `ok`; renderer callers must follow the corresponding interface.

## Authentication and authorization

[auth-service.cjs](../electron/services/auth-service.cjs) verifies passwords against stored hashes and accepts active `admin` and `cashier` accounts. The current session is held in main-process memory and cleared on logout. The schema permits `manager` and `staff` values, but the login query excludes them.

[password.cjs](../electron/security/password.cjs) derives password hashes with Node.js `scryptSync`, a random salt and a timing-safe comparison helper. First-Time Setup uses the same helper for the Administrator CNIC recovery value. This describes the implementation; it is not a general security assurance.

[ipc-access-control.cjs](../electron/security/ipc-access-control.cjs) replaces `ipcMain.handle` to wrap handlers registered **after** installation. For those handlers:

- Public setup/authentication channel names bypass the session check.
- Other calls require an authenticated session.
- `admin` sessions pass the channel-level role check; service-specific validation still applies.
- `cashier` sessions may use `products:metadata` and the sales product-search, available-serial, sale-creation, receipt-preview, PDF and print channels listed in `CASHIER_CHANNELS`.
- Other roles are denied non-public calls.

Registration order creates two exceptions. First-time setup and cloud-backup handlers are registered before the wrapper, so it does not cover them. The setup service checks setup completion and existing active Administrators. Cloud-backup mutation and restore entry points call `requireAdmin(payload)`, which verifies supplied Administrator credentials independently of the current login session. Cloud-backup status and local-folder opening do not call that credential check. Renderer navigation restrictions must not be treated as authorization for those handlers.

## Database and business operations

[database.cjs](../electron/database/database.cjs) opens a shared synchronous `better-sqlite3` connection. Initialization enables WAL journaling, foreign keys and a 5,000 ms busy timeout, creates the users table, and invokes the domain schema functions. Schema updates are implemented in these initialization modules rather than a separate migration runner.

Business services execute SQL through the shared connection. Sale creation and stock adjustments use database transactions to group their related writes. Reporting reads stored records and computes summaries for the requested date range; there is no separate reporting datastore.

| Domain | Implementation responsibilities |
| --- | --- |
| Products and inventory | Product records, available stock, serial numbers, adjustments and movement history |
| Purchases and suppliers | Incoming purchases, supplier records, balances and payments |
| Sales and returns | Billing, persisted sale records, returns and exchanges |
| Installments and customers | Agreements, payments, balances and customer records |
| Expenses, dashboard and reports | Expense records and operational summaries |
| Settings and account services | Business configuration, users, account profiles and recovery operations |

Service code defines transaction boundaries and calculations. The presence of these modules does not establish that every business scenario has been tested.

## Receipts, printing and PDF output

[receipt-service.cjs](../electron/services/receipt-service.cjs) generates receipt and report HTML. Renderer pages display that HTML in preview iframes; shared receipt components provide preview controls and design interfaces. The return/exchange form uses the sales receipt API for its generated receipt.

Printing creates a hidden Electron window, loads the HTML, and calls `webContents.print` with an interactive print dialog and A4 page settings. PDF operations use `webContents.printToPDF` and save dialogs. The receipt service also includes installment agreement/payment documents, sample receipts and a late-customer report. Print/PDF windows disable Node integration, enable context isolation and enable the sandbox. Physical output and complete document workflows remain untested in the audit.

## Google OAuth and token storage

[cloud-backup-service.cjs](../electron/services/cloud-backup-service.cjs) loads private OAuth configuration from the locations documented in the [README](../README.md#optional-google-drive-configuration). Authorization proceeds as follows:

1. Generate an OAuth state value and a PKCE verifier with an S256 challenge.
2. Start an HTTP listener on an available port bound to `127.0.0.1`, using `/oauth2callback`.
3. Open Google's authorization URL in the system browser, requesting `openid`, `email` and `drive.file` scopes with offline access.
4. Validate callback state and exchange the authorization code and PKCE verifier for tokens.
5. Retrieve the account email and require a refresh token before storing the connection.

Subsequent Drive requests use access tokens and the refresh-token flow. Runtime tokens are written to `rana-google-drive-token.json` in the user-data directory. When available, Electron `safeStorage` encrypts the serialized token payload. Otherwise, the service writes Base64-encoded JSON with `encrypted: false`; **Base64 is not encryption**. Backup settings are stored separately as JSON and may contain private account information.

## Local and cloud backups

Two services provide backup operations:

- [backup-service.cjs](../electron/services/backup-service.cjs) supplies the local backup API, using a configured backup directory or the Documents default.
- `cloud-backup-service.cjs` supplies scheduled local backups, manual local copies, optional Drive uploads, listing and restoration. Its scheduler runs in the Electron process and checks for a missed daily backup after startup; it cannot run while the application is closed.

Both services use SQLite's backup API through `database.backup`. The cloud workflow creates a local backup before attempting upload; an upload failure is returned as a warning and recorded in settings. Its retention routines prune local automatic backups and Drive backup lists according to retained settings.

Restore checks the SQLite file header, preserves the current database when applicable, closes the connection, copies the selected database into place and schedules an application relaunch. The local backup API creates a sibling safety copy when the database exists; the cloud service creates an emergency SQLite backup under Documents before replacement. A header check does not establish full database integrity or schema compatibility. See [operational recovery guidance](MANIFEST.md#backup-and-recovery).

## Storage and packaging

[app-identity.cjs](../electron/config/app-identity.cjs) sets user data to `%APPDATA%\Rana Electronics POS`. The database is stored beneath it at `data\rana-electronics.db`. OAuth configuration, tokens and backup settings are separate from the database. Backup files alone therefore do not reproduce every application setting or Google connection.

Vite compiles the renderer into `dist/`. Electron Builder packages the compiled renderer, Electron modules, build resources, package metadata and required runtime dependencies in ASAR format, with `better-sqlite3` unpacked. The configuration explicitly includes a locally supplied `electron/google-oauth.json`.

[package.json](../package.json) targets Windows x64 NSIS output in `release/`, using application ID `com.ranaelectronics.pos`. It configures an assisted, per-user installer, selectable installation location, desktop/Start menu shortcuts and preservation of application data on uninstall. These are configuration facts, not verified installer behavior. The `build/` directory contains required icons. The obsolete `CLIENT_DEPLOY/` directory was removed; the retained production PowerShell script can regenerate it as deployment output.

## Verification limits

Static source inspection, syntax checks and a renderer build do not validate live financial calculations, recovery reliability, printer output, Google authorization or installation. Live application, printing, OAuth, backup/restore and installer tests were not completed. The [manifest](MANIFEST.md) records maintenance guidance and known constraints.
