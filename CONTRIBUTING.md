# Contributing

Thank you for considering a contribution to Rana Electronics POS.

This repository contains a Windows Electron desktop application for retail billing, inventory, installments, and related shop operations. Please keep changes focused and preserve existing business behavior unless a change is explicitly intended.

## Before you start

1. Read the [README](README.md) for setup, commands, and project structure.
2. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) before changing IPC, authorization, storage, printing, or backups.
3. Read [SECURITY.md](SECURITY.md) before reporting a vulnerability or handling credentials.

## Development setup

Use Windows, Node.js 22.12.0 or later, and npm. Install Python and Visual Studio Build Tools with the **Desktop development with C++** workload before `npm ci`. Native SQLite installation and packaging can invoke `node-gyp`, which needs those tools.

```powershell
npm.cmd ci
npm.cmd run dev:electron
```

If PowerShell allows the npm command shim, `npm` can be used in place of `npm.cmd`.

Useful checks:

```powershell
npm.cmd run lint
npm.cmd run build
```

`package.json` does not currently declare an automated test script. For behavior changes, describe the manual verification you performed with non-production data.

## How to contribute

1. Create a short-lived branch from `main`.
2. Keep the change limited to one concern.
3. Do not commit generated output, local databases, backups, OAuth files, tokens, or personal records.
4. Run lint and the renderer build.
5. Open a pull request that explains the purpose of the change and how it was checked.

Suggested branch names:

- `docs/...` for documentation
- `fix/...` for defect corrections
- `feat/...` for new behavior

## Pull request expectations

Please include:

- A short summary of the change
- The reason for the change
- Commands used to verify it
- Any remaining risk, especially around billing, stock, installments, printing, backup, or restore

Do not include:

- Real customer, supplier, CNIC, phone, or sales data
- Google OAuth client secrets or tokens
- Local database files or backup archives
- Unrelated formatting or dependency churn

## Coding notes

- Renderer code lives in `src/` and talks to the main process through the preload bridge.
- Privileged work belongs in `electron/`.
- Keep Node.js integration disabled in renderer windows.
- Do not treat sidebar visibility as authorization. Access control belongs in the main process.
- Preserve existing IPC channel names and response shapes unless the change is coordinated across renderer and main-process callers.

## Documentation

If a change affects setup, commands, configuration, or user-visible behavior, update the relevant documentation in the same pull request.

## Security issues

Do not open a public issue for a vulnerability. Follow [SECURITY.md](SECURITY.md).

## License

This project is licensed under the [MIT License](LICENSE). By contributing, you agree that your contributions will be licensed under the same terms.
