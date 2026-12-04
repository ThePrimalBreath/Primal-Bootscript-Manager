# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions are `MAJOR.MINOR`, and `versionCode` in `module.prop` rises with every release.

## [Unreleased]

## [1.0] - 2026-12-03

First public release.

### Added

- Three boot stages (super early, standard, post-boot) with per-script time limits, retries, background mode, start delay and "wait for" conditions.
- Success checks: exit code, output scan, read-back, or a custom check command.
- Review panel for risky or broken scripts, and signatures for tamper detection.
- Logs, last-boot card, boot summary notification and bootloop guard.
- Backup and restore, single-script export and import, trash, safety backups and found-on-phone import.
- Action button modes, power menu, home-screen shortcut and themes.
- Update checks through `updateJson`.

[Unreleased]: https://github.com/ThePrimalBreath/Primal-Bootscript-Manager/compare/v1.0...HEAD
[1.0]: https://github.com/ThePrimalBreath/Primal-Bootscript-Manager/releases/tag/v1.0
