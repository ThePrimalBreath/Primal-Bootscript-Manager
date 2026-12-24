# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions are `MAJOR.MINOR`, and `versionCode` in `module.prop` rises with every release.

## [Unreleased]

## [1.1] - 2026-12-24

### Added

- A **Check for updates** button at the top of Settings. It shows whether a newer version is out, what changed in it, and a button that opens the download page. It contacts GitHub only when you tap it.

## [1.0] - 2026-12-22

First public release.

### Added

- Three boot stages (super early, standard, post-boot) with per-script time limits, retries, background mode, start delay and "wait for" conditions.
- Success checks: exit code, output scan, read-back, or a custom check command.
- Review panel for risky or broken scripts, and signatures for tamper detection.
- Logs, last-boot card, boot summary notification and a bootloop guard that also covers the post-boot stage.
- Backup and restore, single-script export and import, trash, found-on-phone import, and safety copies saved before each update, restore and import (listed in Settings with Restore).
- A full or read-only disk is reported, and leaves your scripts, trash and safety copies as they were.
- Restoring a backup checks its scripts first and offers to bring risky ones back switched off.
- Action button modes, power menu, home-screen shortcut and themes.
- Update checks through `updateJson`.

### Known limits

- Tested with simulated boots on a computer, not on every phone and root manager.
- Scripts can be up to 90 KB in the editor.
- The bootloop guard does not catch a script that restarts the phone more than 30 seconds after the post-boot stage ends.

[Unreleased]: https://github.com/ThePrimalBreath/Primal-Bootscript-Manager/compare/v1.1...HEAD
[1.1]: https://github.com/ThePrimalBreath/Primal-Bootscript-Manager/compare/v1.0...v1.1
[1.0]: https://github.com/ThePrimalBreath/Primal-Bootscript-Manager/releases/tag/v1.0
