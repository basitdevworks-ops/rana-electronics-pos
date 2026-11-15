# Rana Electronics POS

Rana Electronics POS is a Windows desktop application for billing, inventory and related retail operations. The current application version is **1.3.0**, as defined in [package.json](package.json).

## Capabilities

The source implements Billing/POS, products, inventory, purchases, supplier payments, sales, returns and exchanges, installment agreements and payments, customer records, expenses, dashboards, reports, account management, settings, receipt design, A4 printing, PDF output, local backups and optional Google Drive backups. See the [feature inventory](docs/MANIFEST.md#feature-inventory) for implementation locations.

## Technology and prerequisites

| Component | Declared range | Locked version |
| --- | --- | --- |
| React and React DOM | `^19.2.7` | `19.2.8` |
| Vite | `^8.1.1` | `8.1.5` |
| Electron | `^42.5.0` | `42.5.0` |
| better-sqlite3 | `^13.0.1` | `13.0.1` |
| Electron Builder | `^26.15.3` | `26.15.3` |

Use Windows and Node.js **22.12.0 or later**, with npm. This satisfies the relevant engine requirements in the current lockfile. Previous static validation used Node.js `24.15.0` and npm `11.12.1`; this does not establish compatibility with every later release. The native SQLite module must match the runtime ABI; see [troubleshooting](docs/MANIFEST.md#troubleshooting).

## Development

From the project root:

```powershell
npm.cmd ci
npm.cmd run dev:electron
```

`npm.cmd` avoids PowerShell's restriction on the `npm.ps1` command shim without changing the execution policy. Dependency installation is required for a fresh checkout; it was not repeated during the documentation audit.

| Command | Purpose |
| --- | --- |
| `npm.cmd run dev` | Start the Vite renderer development server |
| `npm.cmd run electron` | Wait for `http://localhost:5173`, then start Electron |
| `npm.cmd run dev:electron` | Run both development processes concurrently |
| `npm.cmd run lint` | Run Oxlint |
| `npm.cmd run build` | Build the renderer into `dist/` with relative asset paths |
| `npm.cmd run preview` | Preview the compiled renderer without the Electron backend |
| `npm.cmd run dist` | Build the renderer and package a Windows x64 NSIS installer into `release/`, with publishing disabled |

The Electron development window uses port `5173`; ensure Vite serves that port. Opening the renderer in an ordinary browser does not provide `window.electronAPI`.

## Initial setup and accounts

For a fresh database, First-Time Setup collects the shop name, Administrator details, a 13-digit Administrator CNIC and a separate Cashier account. Usernames must differ; passwords require at least eight characters. Passwords and the Administrator CNIC recovery value are hashed using the application's password helper. Existing active Administrator installations are marked configured by the setup service.

Login accepts active `admin` and `cashier` accounts. Cashier navigation is restricted to Billing/POS. Main-process authorization also limits guarded Cashier IPC calls, but the guard does not wrap every registered handler. Cloud-backup operations use separate checks. See [authorization boundaries](docs/ARCHITECTURE.md#authentication-and-authorization) for the exact scope.

## Data and backups

The database is stored at `%APPDATA%\Rana Electronics POS\data\rana-electronics.db`. Keep application data separate from source and build output. Do not delete the user-data directory when rebuilding or reinstalling.

Backup services create SQLite backup files and support local restoration and optional Google Drive upload/restoration. The cloud-backup scheduler runs within the application process; it is not a separate Windows service. See [backup and recovery](docs/MANIFEST.md#backup-and-recovery) for locations, procedures and validation limits.

## Private Google OAuth configuration

Google Drive integration requires privately provisioned OAuth configuration and live account authorization. It is optional for local POS functionality. A fresh checkout does not include the ignored local `electron/google-oauth.json`.

Supply a flat JSON configuration with `client_id` and `client_secret` fields for the intended OAuth application. The loader also accepts `clientId` and `clientSecret`. It searches these locations in order:

1. `%APPDATA%\Rana Electronics POS\google-oauth.json`
2. `electron/google-oauth.json` relative to the application code
3. `google-oauth.json` in Electron's resources directory

Use credentials configured for the application's browser authorization and loopback callback flow. Without valid configuration, Google Drive setup is reported as unavailable. The existing package configuration explicitly includes `electron/google-oauth.json` when present: Git exclusion does **not** prevent that file from entering an installer. Review credential distribution before packaging.

Runtime tokens and private backup settings are stored under the user-data directory. Do not commit credentials, tokens, databases, backup files or personal records. Token encryption depends on Electron `safeStorage` availability; the fallback is not encrypted. See [OAuth and token storage](docs/ARCHITECTURE.md#google-oauth-and-token-storage).

## Build and maintenance constraints

The package scripts keep renderer output in `dist/` and installer output in `release/`. Required build icons are retained in `build/`. The NSIS configuration specifies a per-user, assisted installer and preserves application data on uninstall; actual installation and uninstall behavior remains untested in this audit.

**Do not use [scripts/build-production.ps1](scripts/build-production.ps1) as a routine build command without review.** It defaults to version `1.0.0`, rewrites package configuration and documentation, stops running application processes, recursively deletes output/deployment directories and removes root patch files. It can overwrite the current version and discard local artifacts. It was not executed during repository preparation or this audit.

The lockfile's top-level and root-package version fields remain `0.0.0`, while `package.json` specifies `1.3.0`. Direct dependency specifications match. This is a root metadata inconsistency; the lockfile and dependencies were left unchanged. Resolve it through a separately reviewed maintenance change.

## Verification status

Prior repository validation completed source-integrity comparisons, lint, Electron syntax checks, an isolated renderer build, local documentation-link checks, ignore-rule probes and targeted secret scanning. Lint reported three unused-function warnings. These results do not demonstrate operational readiness.

Live application, physical printing, Google OAuth, backup/restore and installer tests were **not completed**. No automated test script is declared in `package.json`, and these documents make no CI coverage claim. Validate those workflows with non-production data before distributing an installer.

## Documentation

- [Architecture](docs/ARCHITECTURE.md): processes, IPC, authorization, storage and integration flows.
- [Repository manifest](docs/MANIFEST.md): source inventory, operations, troubleshooting and maintenance workflow.
- [Changelog](CHANGELOG.md): documented repository changes and the known application version baseline.
