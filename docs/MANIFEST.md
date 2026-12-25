# Repository Manifest and Operations

This reference describes the source inventory and maintenance procedures for application version **1.3.0**. It is not an inventory of a verified deployed installation. Development commands and dependency versions are maintained in the [README](../README.md); process and authorization details are maintained in the [architecture](ARCHITECTURE.md).

## Feature inventory

| Feature | Primary implementation |
| --- | --- |
| Billing, sales and sale details | `src/pages/Billing/`, `src/pages/Sales/`, `src/pages/SaleDetails/`; `electron/services/sales-service.cjs` |
| Products, serial numbers and inventory | Product/inventory pages; `product-service.cjs`, `inventory-service.cjs` |
| Purchases, suppliers and payments | Purchase/supplier pages; `purchase-service.cjs` |
| Returns and exchanges | Return pages; `return-service.cjs` |
| Installment agreements, payments and balances | Installment pages; `installment-service.cjs` |
| Customer records | Customer pages; `customer-service.cjs` |
| Expenses, dashboard and reports | Corresponding pages; `expense-service.cjs`, `dashboard-service.cjs`, `report-service.cjs` |
| Setup, login, account management and recovery | Setup/login/users/settings pages; setup, auth, user and security services |
| Settings, receipt design, previews, printing and PDF | Settings and receipt components; `settings-service.cjs`, `receipt-service.cjs` |
| Local and Google Drive backups | Backup page; `backup-service.cjs`, `cloud-backup-service.cjs` |

Service filenames in this table are relative to `electron/services/`. Features are identified from source; their presence does not indicate completed end-to-end testing.

## Project structure

| Path | Purpose |
| --- | --- |
| `src/` | React entry point, application page registry, pages, layouts, components, styles and assets |
| `electron/main.cjs` | Startup, windows, IPC registration and scheduler lifecycle |
| `electron/preload.cjs` | Renderer API bridge |
| `electron/config/app-identity.cjs` | Product identity and user-data directory |
| `electron/database/` | SQLite connection, domain schemas and schema verification utility |
| `electron/ipc/` | Domain handler registration |
| `electron/security/` | Password helpers and IPC access wrapper |
| `electron/services/` | Business operations, accounts, printing and backup implementations |
| `electron/seed-admin.cjs` | Account maintenance utility; creates or updates an Administrator using environment-provided credentials |
| `public/` | Public SVG assets, branding and splash imagery |
| `build/` | Required Windows `.ico` and PNG branding resources |
| `scripts/build-production.ps1` | Legacy production workflow with configuration rewrites and deletion operations |
| `index.html`, `vite.config.js` | Renderer entry and React/Vite configuration |
| `package.json`, `package-lock.json` | Application metadata, commands, packaging configuration and dependency lock |
| `.gitignore` | Generated-output, historical-material and private-state exclusions |

The primary documents are [README](../README.md), [CHANGELOG](../CHANGELOG.md), [CONTRIBUTING](../CONTRIBUTING.md), [SECURITY](../SECURITY.md), [LICENSE](../LICENSE), [ARCHITECTURE](ARCHITECTURE.md) and this manifest.

## Development and configuration

Use the Windows/Node.js prerequisites and `npm.cmd` commands in the README. `npm.cmd ci` installs the locked dependencies; it does not provision OAuth credentials or validate the desktop application. No `.env` file is required by the documented startup workflow. The account maintenance utility separately reads `RANA_ADMIN_USERNAME` and `RANA_ADMIN_PASSWORD`; it writes account data and is not a routine setup or validation command.

Google Drive requires the private configuration described under [OAuth setup](../README.md#optional-google-drive-configuration). The loader expects flat fields, rather than an unmodified nested OAuth download. Provision the configuration through a private channel. Do not place real credentials in documentation, command history intended for sharing, or tracked files. Local-only operation does not require a Google connection.

## Database handling

The live database is `%APPDATA%\Rana Electronics POS\data\rana-electronics.db`. The application initializes schemas when it opens the database. Native SQLite operations execute in the main process; renderer components access them through IPC.

Do not delete the user-data directory as part of build cleanup, run account/schema utilities against production data for validation, or copy an active database without accounting for its WAL state. Prefer the application's SQLite backup operations. Test schema and dependency changes using a separate Windows profile or test environment with non-production data; the current identity module uses a fixed product-specific user-data path.

## Backup and recovery

| Operation | Default location or behavior |
| --- | --- |
| Local backup API | Configured `backup_directory` setting, otherwise Documents under `Rana Electronics Backups` |
| Cloud service automatic/local-first backup | Documents under `Rana Electronics Backups\Automatic` |
| Cloud service manual local backup | Save dialog defaults to `Rana Electronics Backups\Manual` |
| Cloud service emergency pre-restore copy | Documents under `Rana Electronics Backups\Emergency Before Restore` |
| Local API pre-restore copy | Sibling of the database with a `.before-restore-<timestamp>` suffix, when the database exists |
| Google Drive | Application-managed `Rana Electronics POS Backups` folder |

For backup operations:

1. Use the application's backup interface and select the intended local or Drive operation. Cloud-backup management requires supplied Administrator credentials.
2. Confirm the returned result and backup location. For a local-first operation, inspect any Drive upload warning separately from local-backup success.
3. Retain an independent secure copy according to the business's retention requirements. The scheduler runs only while the application is running.

For recovery:

1. Preserve the current data and select a backup from a known source. Validate its business contents and compatibility in a separate test environment where possible.
2. Use the application's local or Drive restore operation. The implementation checks the SQLite header and creates the applicable safety copy before replacement; it does not perform a complete integrity or compatibility check.
3. Allow the application to restart, then verify accounts, balances, inventory, reports and representative receipts before resuming operations.

Database backup files contain business data, but do not include the separate OAuth configuration, runtime token file or JSON backup settings. Reprovision or reconnect those components as required. These procedures describe implementation and recommended verification; a live restore was not performed during repository preparation or this audit.

## Build and deployment

Use `npm.cmd run lint`, `npm.cmd run build` and, when intentionally packaging, `npm.cmd run dist`. The last command generates a Windows x64 NSIS installer with publishing disabled. Renderer output belongs in `dist/`; installers belong in `release/`; retain `build/` as source assets. The obsolete `CLIENT_DEPLOY/Rana Electronics POS v1.0.0/` installer and checksum were permanently removed, followed by the empty deployment directories. The current `1.3.0` installer remains in `release/`. No application runtime or package script requires `CLIENT_DEPLOY/`.

Before distributing an installer, review the version and private OAuth provisioning, then test installation, fresh setup, existing-data retention, role behavior, representative transactions, printing, PDF output, backup/restore and Google authorization in a suitable test environment. Review the packaged contents: an ignored local OAuth file can still be explicitly included by Electron Builder.

**The production PowerShell script is potentially destructive.** `scripts/build-production.ps1` defaults to `1.0.0`, changes package metadata/configuration, writes documentation, stops application processes, recursively removes `dist/`, `release/`, `CLIENT_DEPLOY/` and `out/`, and deletes matching root scripts and archives. It then recreates `CLIENT_DEPLOY/Rana Electronics POS v<Version>/` and copies a generated installer into it with a checksum and installation instructions. The directory is generated output, not a required input; the default parameter can recreate a `1.0.0` deployment directory. Review its parameters and every affected path before considering execution. It is not a safe routine build command and was neither executed nor modified during this cleanup.

## Troubleshooting

| Symptom | Verification or corrective action |
| --- | --- |
| PowerShell rejects `npm.ps1` | Use `npm.cmd` as shown in the README |
| Electron waits indefinitely for development startup | Confirm Vite is reachable at `http://localhost:5173` and another process has not forced Vite to use a different port |
| Browser preview cannot perform POS operations | Use Electron; browser-only preview has no preload IPC bridge |
| `npm ci` or `npm run dist` fails with a Visual Studio or `node-gyp` error | Install Python and Visual Studio Build Tools with the Desktop development with C++ workload, then retry the documented command |
| Native SQLite module reports an ABI mismatch | Check Node/Electron versions and installation state; review an Electron-compatible native rebuild using the declared `@electron/rebuild` tool before packaging |
| Google Drive setup is unavailable | Check the private configuration's flat fields and loader locations without exposing their values |
| Google connection is absent after moving to another profile | Provision the configuration and authorize the account again; token storage can depend on the original OS profile |
| Backup succeeds locally but Drive upload fails | Inspect the returned warning, connection state and last-error status; preserve the local backup |
| Scheduled backups do not occur | Confirm the application is running, automatic backup is enabled and the configured time is correct |
| Printing or PDF output differs from preview | Reproduce with test records, inspect the selected printer/A4 settings and PDF output; physical output is not covered by static validation |

These are diagnostic steps, not assertions that each failure mode or remedy has been reproduced.

## Security and Git exclusions

Keep databases, backups, personal records, OAuth configuration, tokens, backup settings and environment secrets outside version control. `.gitignore` excludes the known file patterns and generated directories; it does not inspect arbitrary content or protect packaged artifacts.

The authorization wrapper has registration-order exceptions, and token storage has an unencrypted fallback. Review the [actual security boundaries](ARCHITECTURE.md#authentication-and-authorization) before changing permissions or distributing the application. Do not describe renderer navigation, ASAR packaging or Base64 encoding as security controls.

`node_modules/`, `dist/`, `release/`, `CLIENT_DEPLOY/` and `.repo-validation/` are excluded from Git. Historical patches, snapshots and superseded documents are retained in the local `.repo-validation/archive-2026-11-15/` archive with an archive manifest and SHA-256 records. That archive is not included in a fresh clone; preserve it separately if required. Source, icons, schemas, the package lock and the retained maintenance script remain repository candidates.

## Git workflow and version maintenance

The repository is on `main` and has no commits at the time of this audit. The following is a proposed workflow for maintenance after publication, not an existing enforced branch policy:

1. Create a short-lived branch from `main` for each change and keep changes focused.
2. Review the diff and candidate files for generated output, secrets and unintended data changes.
3. Run applicable lint, syntax and renderer-build checks; add targeted functional verification for changed behavior.
4. Review changes before merging. Configure branch protection or CI separately if required; neither is claimed here.

Use semantic versioning for future application changes, update the changelog with verified user-visible changes, and keep package version metadata consistent in a separately reviewed change. Current `package.json` is `1.3.0`; the lockfile's top-level and root-package version fields remain `0.0.0`, although direct dependency specifications match. Do not silently regenerate dependencies as part of a documentation correction. Review native-module compatibility and schema impact when updating dependencies.

## Verification status and limitations

Previous repository checks passed source-integrity comparisons, 53 Electron syntax checks, an isolated renderer build, documentation links, ignore-rule probes and targeted candidate secret scanning. Oxlint completed with three unused-function warnings in the cloud-backup and installment services. The package manifest declares a lint command but no automated test command.

The documentation audit checks Markdown structure, local links, command definitions, candidate-file scope and source hashes. Live application, printing, OAuth, backup/restore and installer tests were not completed. No production-readiness, full-security-audit, CI-coverage or tested-recovery claim is made.
