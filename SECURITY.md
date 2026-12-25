# Security Policy

## Supported versions

The current source baseline is application version **1.3.0**, as defined in [package.json](package.json). Security fixes, when made, are expected to target that current source unless a later version is published.

## Reporting a vulnerability

Please report suspected vulnerabilities privately. Do not open a public GitHub issue for a security problem.

GitHub private vulnerability reporting is currently disabled for this repository. Until it is enabled, contact the repository owner through GitHub using a private channel associated with [basitdevworks-ops/rana-electronics-pos](https://github.com/basitdevworks-ops/rana-electronics-pos).

Include:

- A description of the issue
- The affected version or commit
- Steps to reproduce, using non-production data
- The impact you observed
- Any suggested mitigation, if you have one

Please do not include live customer records, passwords, CNIC values, OAuth secrets, tokens, or database files in the report.

## What to keep private

Do not commit or publish:

- SQLite databases, WAL files, or backup archives
- `google-oauth.json` or other OAuth client configuration
- Google Drive token files
- Backup settings that identify a private account
- `.env` files or Administrator seed credentials
- Real shop, customer, supplier, or sales records

`.gitignore` excludes the known private file patterns. It does not inspect file contents, and Electron Builder can still package a local `electron/google-oauth.json` if that file is present.

## Handling local business data

The live database is stored outside the repository at:

```text
%APPDATA%\Rana Electronics POS\data\rana-electronics.db
```

Treat that directory, local backup folders, and Google Drive backup folders as confidential business data.

## Known implementation notes

These notes describe the current source. They are not a completed security audit.

- Passwords and the Administrator CNIC recovery value are hashed with Node.js `scrypt`.
- The Electron window uses context isolation, disables Node.js integration, and enables the sandbox.
- Cashier access is limited in the renderer and in the IPC guard for handlers registered after that guard is installed.
- First-time setup and cloud-backup handlers are registered before the IPC guard. Cloud-backup mutation and restore entry points perform a separate Administrator credential check.
- Google Drive tokens are encrypted with Electron `safeStorage` when that API is available. If it is not available, the token file is stored as Base64-encoded JSON. Base64 is not encryption.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the current authorization and token-storage details.

## Dependency updates

Dependency advisories should be reviewed before packaging or distribution. Do not apply lockfile or native-module updates as an unreviewed side effect of documentation work.
