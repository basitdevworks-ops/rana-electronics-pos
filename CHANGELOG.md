# Changelog

This file records verified repository changes. It does not reconstruct an undocumented application release history.

## Unreleased

### Documentation

- Rewrote the README for open-source setup, features, architecture, configuration, and contribution pointers.
- Added CONTRIBUTING.md and SECURITY.md.
- Added the MIT LICENSE file and documented Windows C++ build-tool requirements plus current install and packaging limitations.
- Clarified dependency ranges and locked versions, development commands and packaging requirements.
- Documented the IPC registration-order exceptions, service-level backup authorization and unencrypted token-storage fallback.
- Added operational guidance for backups, troubleshooting and future repository maintenance.
- Distinguished completed static checks from uncompleted application and integration tests.

## Repository preparation - 2026-11-15

### Maintenance

- Updated Git exclusions for generated artifacts, historical patches, runtime data and credentials while retaining required build assets.
- Preserved historical patches, rollback material and superseded documentation in a SHA-256-verified local archive.
- Consolidated primary documentation into README, changelog, architecture and manifest.
- Retained application source, dependency files and application version without changes.

## 1.3.0 - current source baseline

[package.json](package.json) identifies the application as version `1.3.0`. The current source capabilities are listed in the [manifest](docs/MANIFEST.md#feature-inventory).

A release date and a complete per-version change history have not been established. Historical documents describe earlier `1.0.0` workflows, and archived patches describe individual fixes; neither establishes a complete release history. The lockfile root version fields remain `0.0.0` and are not used here as the application release version.
