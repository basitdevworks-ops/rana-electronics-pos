# Rana Electronics POS

Rana Electronics POS is a Windows desktop point-of-sale application for electronics retail. It keeps billing, stock, customers, suppliers, installment accounts, expenses, and reports on a local computer, with optional Google Drive backups.

The current application version is **1.3.0**, as defined in [package.json](package.json).

## Purpose

The software is built for a shop counter that sells electronic products, including items tracked by serial number, and that also offers installment sales. Staff use it to:

- Ring up cash, Easypaisa, JazzCash, and bank-transfer sales
- Track product stock, serial numbers, and low-stock items
- Record supplier purchases and payable balances
- Manage installment agreements, guarantors, and payment receipts
- Review daily cash movement, profit, expenses, and stock reports
- Keep a local SQLite database and optional Google Drive backups

Currency formatting in the interface uses **PKR**. The application stores business data on the local machine. It does not include a separate business API server.

## Features

The following capabilities are implemented in the current source. Their presence does not mean every workflow has been tested end to end.

### Sales and billing

- Billing / POS with product search, serial selection, discounts, held bills, and last-receipt reprint
- Payment methods: cash, Easypaisa, JazzCash, and bank transfer, with bank selection for transfers
- Sales history, sale details, receipt preview, A4 printing, and PDF export
- Bill correction for eligible sales
- Returns and exchanges, including refund handling and receipt output

### Catalog, stock, and purchasing

- Product records with code, barcode, category, brand, model, variant, color, rack location, cash price, installment price, warranty, and optional serial tracking
- Inventory summaries, stock adjustments, serial handling, and movement history
- Purchase recording, purchase history, supplier invoices, and payable balances
- Supplier records and supplier payments

The Purchases and Purchase Form pages are registered in the application. The current sidebar does not include a Purchases entry, and no other page currently navigates to those screens.

### Customers and installments

- Customer profiles with phone, CNIC, address, and notes
- Customer detail views covering related sales and returns
- Installment sales with down payment, schedule, guarantor details, and installment pricing
- Installment account tracking, due and overdue status, payment collection, and printable agreements and payment receipts

### Operations and administration

- Dashboard with today's sales, net cash, profit, bill counts, stock value, low stock, and installment follow-up
- Expense recording and period filters
- Date-range reports for sales, profit, expenses, installments, and stock
- First-time setup for shop name, Administrator account, Administrator CNIC recovery value, and Cashier account
- Login for active Administrator and Cashier accounts, with password recovery
- Administrator user management, including Cashier account maintenance
- Shop settings and receipt designer
- Local backups, scheduled local backups, restore, and optional Google Drive backup and restore

Cashier navigation is limited to Billing / POS. Administrator accounts can open the full management interface.

## Technology stack

| Component | Role | Declared range | Locked version |
| --- | --- | --- | --- |
| React and React DOM | Renderer UI | `^19.2.7` | `19.2.8` |
| Vite | Renderer development server and production build | `^8.1.1` | `8.1.5` |
| Electron | Windows desktop shell | `^42.5.0` | `42.5.0` |
| better-sqlite3 | Embedded SQLite database | `^13.0.1` | `13.0.1` |
| Electron Builder | Windows x64 NSIS packaging | `^26.15.3` | `26.15.3` |
| lucide-react | Interface icons | `^1.25.0` | `1.25.0` |
| Oxlint | Linting | `^1.74.0` | `1.74.0` |

`bcryptjs` is declared in [package.json](package.json). Password hashing in the current source uses Node.js `scrypt` in [electron/security/password.cjs](electron/security/password.cjs).

## System architecture

The application is a local Electron desktop program:

1. React renders the interface in the Electron window.
2. A preload script exposes a frozen `window.electronAPI` bridge, plus `window.ranaBackupAPI` for backup operations.
3. Electron IPC handlers call main-process services.
4. Services read and write a SQLite database through `better-sqlite3`.
5. Receipt, print, and PDF work uses hidden Electron windows.
6. Optional Google Drive backup uses OAuth in the system browser and a loopback callback.

```text
React renderer
    -> Preload bridge
        -> Electron IPC handlers
            -> Business and backup services
                -> Local SQLite database
                -> Local backup files and settings
                -> Print and PDF windows
                -> Google OAuth and Drive, when configured
```

Development mode loads the renderer from `http://localhost:5173`. Packaged mode loads `dist/index.html`. The live database is stored at:

```text
%APPDATA%\Rana Electronics POS\data\rana-electronics.db
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for process, IPC, authorization, storage, and backup details.

## Prerequisites

- Windows
- Node.js **22.12.0 or later**
- npm
- Python
- Visual Studio Build Tools, or Visual Studio, with the **Desktop development with C++** workload

The lockfile requires Node.js 22.12.0 or later for Electron. The native SQLite dependency is `better-sqlite3`. Version 13.0.1 includes a Windows x64 prebuild, and `npm ci` plus `electron-builder` packaging can still invoke `node-gyp`. That rebuild requires Python and the Windows C++ build tools.

On Windows PowerShell, use `npm.cmd` if `npm.ps1` is blocked by the execution policy.

## Installation and setup

1. Clone the repository and open the project root.

2. Install Python and Visual Studio Build Tools with the **Desktop development with C++** workload if they are not already available. These tools are required when native SQLite installation or packaging runs `node-gyp`.

3. Install the locked dependencies:

```powershell
npm.cmd ci
```

4. Start the desktop application in development:

```powershell
npm.cmd run dev:electron
```

This starts the Vite renderer and then launches Electron. Keep port `5173` available. Opening the renderer in a normal browser does not provide the Electron preload APIs.

5. On a fresh database, complete First-Time Setup:

- Shop name
- Administrator full name, username, 13-digit CNIC, and password
- Cashier full name, username, and password

Usernames must differ. Passwords must contain at least eight characters.

6. Sign in with the Administrator or Cashier account created during setup.

Google Drive backup is optional. Local POS use does not require OAuth configuration.

## Installation and packaging limitations

These limitations were observed from the current repository and a Windows verification pass. They describe the present install and packaging path.

- `better-sqlite3@13.0.1` ships a Windows x64 prebuild, and a standard `npm ci` on Windows can still start `node-gyp rebuild`.
- If Visual Studio C++ tools are missing, `npm ci` fails while installing `better-sqlite3`. The observed error is that no Visual Studio installation could be found.
- `npm run dist` rebuilds native modules for Electron because packaging sets `npmRebuild` to `true`. If the C++ toolchain is missing, the renderer can still build, and installer packaging then fails during the `better-sqlite3` rebuild.
- `package.json` declares `npm run dist` as the packaging command. A successful NSIS installer was not produced in the verification environment that lacked Visual Studio.
- `npm run build` produces the renderer in `dist/` and does not require the native SQLite rebuild.
- `npm run lint` and `npm run build` can succeed after dependencies are present. They do not prove that Electron can load `better-sqlite3` or that an installer can be created.
- Live application startup, printing, Google OAuth, backup and restore, and installer behavior remain unverified in this documentation pass.
- [scripts/build-production.ps1](scripts/build-production.ps1) is a separate legacy workflow. It is not the documented packaging command.

## Development and production commands

| Command | Purpose |
| --- | --- |
| `npm.cmd ci` | Install the locked dependencies |
| `npm.cmd run dev` | Start the Vite renderer development server |
| `npm.cmd run electron` | Wait for `http://localhost:5173`, then start Electron |
| `npm.cmd run dev:electron` | Run the renderer and Electron together |
| `npm.cmd run lint` | Run Oxlint |
| `npm.cmd run build` | Build the renderer into `dist/` with relative asset paths |
| `npm.cmd run preview` | Preview the compiled renderer without the Electron backend |
| `npm.cmd run dist` | Build the renderer and package a Windows x64 NSIS installer into `release/` |

`package.json` does not declare an automated test script.

The packaged installer name is `Rana Electronics POS Setup <version>.exe`. Electron Builder is configured for a per-user NSIS installer that keeps application data on uninstall.

Do not use [scripts/build-production.ps1](scripts/build-production.ps1) as a routine build command without review. It defaults to version `1.0.0`, rewrites package configuration and documentation, stops running application processes, and deletes output directories.

## Configuration and environment variables

Normal application startup does not require a `.env` file.

### Application data

| Item | Location |
| --- | --- |
| User data directory | `%APPDATA%\Rana Electronics POS` |
| SQLite database | `%APPDATA%\Rana Electronics POS\data\rana-electronics.db` |
| Google OAuth configuration | See the locations below |
| Google Drive tokens | User-data directory, as `rana-google-drive-token.json` |
| Backup settings | User-data directory, as `rana-backup-settings.json` |

Keep databases, backups, tokens, and OAuth files outside version control.

### Optional Google Drive configuration

A fresh checkout does not include `electron/google-oauth.json`. To enable Google Drive backup, supply a private JSON file with `client_id` and `client_secret`. The loader also accepts `clientId` and `clientSecret`.

The loader searches these locations in order:

1. `%APPDATA%\Rana Electronics POS\google-oauth.json`
2. `electron/google-oauth.json` relative to the application code
3. `google-oauth.json` in Electron's resources directory

Use credentials configured for the application's browser authorization and loopback callback flow. Without valid configuration, Google Drive setup is reported as unavailable.

The package configuration includes `electron/google-oauth.json` when that file is present. Git exclusion does not prevent a local copy from entering an installer. Review credential distribution before packaging.

### Account maintenance utility

[electron/seed-admin.cjs](electron/seed-admin.cjs) can create or update an Administrator account. It reads:

| Variable | Purpose |
| --- | --- |
| `RANA_ADMIN_USERNAME` | Administrator username |
| `RANA_ADMIN_PASSWORD` | Administrator password, at least eight characters |

This utility writes account data. It is not part of routine setup or validation. Do not run it against production data unless that maintenance action is intended.

## Project structure

```text
rana-electronics-pos/
|-- build/                 Windows icons and branding used by the installer
|-- docs/                  Architecture and repository manifest
|-- electron/              Main process, preload, IPC, services, database, security
|-- public/                Static renderer assets and branding
|-- scripts/               Legacy production packaging script
|-- src/                   React pages, layouts, components, and styles
|-- CHANGELOG.md
|-- CONTRIBUTING.md
|-- index.html
|-- LICENSE
|-- package.json
|-- package-lock.json
|-- README.md
|-- SECURITY.md
`-- vite.config.js
```

| Path | Purpose |
| --- | --- |
| `src/` | React entry point, page registry, pages, layout, components, styles, and assets |
| `electron/main.cjs` | Application startup, window creation, IPC registration, and backup scheduler |
| `electron/preload.cjs` | Renderer API bridge |
| `electron/ipc/` | Domain IPC handlers |
| `electron/services/` | Business operations, accounts, printing, and backups |
| `electron/database/` | SQLite connection and schema initialization |
| `electron/security/` | Password helpers and IPC access control |
| `docs/ARCHITECTURE.md` | Process, authorization, storage, and integration design |
| `docs/MANIFEST.md` | Source inventory, operations, troubleshooting, and maintenance notes |

## Contribution guidelines

Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request. Keep changes focused, do not commit secrets or business data, and run lint and the renderer build before requesting review.

Security reports should follow [SECURITY.md](SECURITY.md).

## License

This project is licensed under the [MIT License](LICENSE).

## Additional documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Repository manifest](docs/MANIFEST.md)
- [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md)
- [Security](SECURITY.md)
- [License](LICENSE)
