<div align="center">

# Primal Bootscript Manager

**Create and manage custom shell bootscripts from a WebUI, with success checks, logs, a bootloop guard and backups**

[![Release](https://img.shields.io/github/v/release/ThePrimalBreath/Primal-Bootscript-Manager?style=flat-square)](https://github.com/ThePrimalBreath/Primal-Bootscript-Manager/releases/latest)
[![Build](https://img.shields.io/github/actions/workflow/status/ThePrimalBreath/Primal-Bootscript-Manager/build.yml?style=flat-square)](https://github.com/ThePrimalBreath/Primal-Bootscript-Manager/actions/workflows/build.yml)
[![Downloads](https://img.shields.io/github/downloads/ThePrimalBreath/Primal-Bootscript-Manager/total?style=flat-square)](https://github.com/ThePrimalBreath/Primal-Bootscript-Manager/releases)
[![License](https://img.shields.io/github/license/ThePrimalBreath/Primal-Bootscript-Manager?style=flat-square)](LICENSE)

</div>

> [!CAUTION]
> Boot scripts run as root, and a bad one can cause a bootloop. Back up your data, know how to disable modules from your root manager's safe mode or recovery, and only run commands you understand. The built-in bootloop guard helps, but it cannot protect against everything.


Run your own shell scripts at boot and manage them from a WebUI. A module for
KernelSU, KernelSU Next, Magisk and APatch (same module format).

You paste a script, pick when it runs, and the module runs it at boot, checks
whether it worked, and keeps logs you can read in the app. Failures are marked
red, verified successes green.

Version 1.0 · Author: Primal Breath · [Changelog](CHANGELOG.md) · [Architecture](docs/ARCHITECTURE.md)

## Install

1. Download `primal-bootscript-v1.0.zip` from the Releases page (or build it, see
   [CONTRIBUTING](CONTRIBUTING.md)), flash it in your root manager, then reboot. The
   install screen shows your device, root manager and what was kept.
2. Open the module's WebUI:
   - KernelSU / KernelSU Next: tap the module's WebUI button.
   - Magisk / APatch: use a WebUI host such as WebUI X or MMRL and enable its
     advanced (exec) API for this module once.

Updating keeps your scripts, settings and logs. A safety backup is made first
(the last 5 are kept). 
## The three boxes

| Box | Runs | Notes |
|---|---|---|
| Super early boot (hidden until switched on in Settings, or until a script is in it) | `post-fs-data`, before Android starts | Blocks boot. The root manager stops this stage after about 10 seconds, so the box gets a short budget (default 8 s, max 9). Avoid `settings`, `pm`, `cmd` and the network. Use `resetprop -n`, not `setprop`. You are warned each time you move a script in. |
| Standard | `service.sh` (late start) | Runs alongside the rest of boot. Android services may not be ready. |
| Post-boot | the manager's boot-completed stage | Android has finished booting. Most scripts belong here. If the manager doesn't run the stage, a fallback in `service.sh` starts it after 5 s. |

Within a box, higher in the list runs first. The number beside each row is its
place in the run order; disabled scripts show "-" and are skipped. Long-press a
row for Edit, Run now, Duplicate, Export, Disable/Enable and Delete.

## Editing a script

- Each command is its own row (up/down buttons to reorder; tap a row's number to copy or remove it, with Undo), or switch to "Edit as full
  script". Scripts with loops, functions or here-docs open as a full script.
- Pasting several lines asks whether to split them into rows.
- Pasted terminal text is cleaned when it runs (`$ ` prompts, `sudo`, `adb shell`,
  curly quotes, odd spaces). Your original text is never changed.
- **Review panel** on Save and Run now: warnings and dangers with Fix, Edit,
  Ignore and "Don't show this again for this script". Covers syntax errors,
  commands that fail at early boot, reboots, destructive commands, misspelled
  commands, download-and-run, hidden decoded code and reverse shells.
- **Advanced** (collapsed): time limit, retries (0 to 5), run in the background,
  stop if a command fails, comment, hide from manager, export and the signature
  details. Post-boot scripts also get "When it starts": start N minutes after
  boot, only run if the previous script worked, and a collapsed "Wait for" row (SIM, network,
  unlock, storage, package manager or your own command).
- **How do we know it worked?** Auto-check (exit code, output scan for error
  patterns, and a read-back of what it changed), exit code only, or your own
  check command compared with an expected output (`re:` starts a regex).
- **Signature** (new scripts are always signed automatically; a script imported from outside PBSM asks whether to sign it): scripts can carry a small footer (ID, created/edited times,
  checksum of the body). Changed outside the app = a prompt to re-sign.
- **Run now** and **Test run log** run the editor text without saving.

**Last boot card:** open a script that has run and the top of the editor shows what
happened on the last boot: result, time, exit code and the output of the last run
(Full log opens the whole file). A script that failed on the last boot paints the
editor red until it runs fine (not in UN-AMOLED).

## Found on phone

Scripts already in `/data/adb/post-fs-data.d` and `/data/adb/service.d` appear
greyed in their box. Tap one to view it, import it (safety-checked, original
moved into the app), hide it or delete it (copied to the trash first).

## Trash and safety backups

Deleted scripts go to the trash (7 days by default, adjustable) with Undo and
restore. Restores and replacing imports take a safety backup first.

## Logs

`/data/adb/primal-bootscript/logs`: the current boot, earlier boots, a trace log
and logs you paste in. The viewer has search, errors-only, Next error, Copy and
Export (to `/sdcard/Backups/PrimalBootscriptManager/logs`). Retention is in
Settings. If the clock isn't set yet at early boot, times show as `boot+Ns` and
are fixed once the clock arrives.

## Boot summary notification

After the post-boot stage a notification summarises the boot (or only failures,
or nothing). It is posted from the root shell, so some ROMs refuse it. Settings
has a test button that says which method worked. Your own
`/data/adb/primal-bootscript/notify.sh` is called with a title and text and takes
priority.

## Bootloop guard

If the phone doesn't finish booting, the guard counts it. After the number of
failed boots you set (default 2, up to 5) it steps in for the stages you choose:
safe mode (skip those scripts until you tap Resume), switch off the script that
was running, or switch off every script in scope.

**Emergency stop without the app:** create an empty file
`/data/adb/primal-bootscript/skip_all` (recovery or adb). No scripts run until
you delete it.

## Backup and restore

Settings > Backup & restore writes one JSON file (scripts with options, order,
signatures, settings, error patterns, appearance) to
`/sdcard/Backups/PrimalBootscriptManager`. Restore from a file (file picker),
from the list, or from pasted text, as a full or selective restore. The dialog
says which version made the backup. Long-press a backup to rename or delete it.
A single script exports as `<name>-primalscript.json` and imports on the New
script page or in Settings.

## Action button

The module's Action button runs one of: health report (default), pause/resume
all scripts, run all, retry failed, self-test, diagnostics file, quick backup,
or your own command (saved with favourites and recent). Choose it in Settings.

## Power menu and About

The power button (top left) offers the modes your phone supports: reboot,
recovery, bootloader, safe mode, and reboot with scripts paused for one boot.
About shows the root manager, kernel, OS, device and data folder.

## Appearance

System (host colours), Light, Dark, AMOLED, or UN-AMOLED (4 glass styles, shuffle,
optional animation). The red "failed on
the last boot" bar on the home screen can be swiped away; it returns when scripts
fail again. Settings > Home screen adds a shortcut icon when the WebUI
host supports it (WebUI X, MMRL).

## Where things live

```
/data/adb/modules/primal-bootscript/   the module (engine: bin/pbsr, WebUI: webroot/)
/data/adb/primal-bootscript/
  scripts/   one .sh and .conf per script
  state/     last results, guard counter, locks
  logs/      boot.log, trace.log, <script>.log, boots/<epoch>/, saved/
  trash/  snapshots/  settings.conf  error-patterns.txt  skip_all (optional)
```

Uninstalling removes logs and state, keeps your scripts and settings, and leaves
them paused so nothing runs by surprise; reinstall and tap Enable all. (Settings
has a "wipe on uninstall" switch.) Delete `/data/adb/primal-bootscript` to
remove everything.

## Command line

The engine works without the WebUI:
`su -c "sh /data/adb/modules/primal-bootscript/bin/pbsr status"`.
Others: `list`, `run <id>`, `verify`, `logs`, `settings get`, `guard info`,
`action <mode>`.

## Module banner

`banner.jpg` (set by the `banner=` line in `module.prop`) is shown on the module card by managers that support it. On KernelSU
managers (they dim it) the installer swaps in a brighter copy; other managers keep
the original.

## Notes and limits

- Notification rights, safe-mode and recovery reboots, and file pickers depend on
  the ROM and the WebUI host. Report anything odd with the boot log.
- Scripts run as root with full access. Only paste commands you understand.

## Compatibility

Written in POSIX `sh` (Android mksh, busybox ash and dash) with no external
dependencies, and a WebUI that uses only the `ksu.exec` API. It is developed and
tested on KernelSU Next; Magisk and APatch are supported through the shared
module format, but reports from other setups are welcome (open an issue with the
boot log and the "About" details).

## License and credits

Free to use with credit; derivative works must use the same license.
[GPL-3.0 with an attribution term](LICENSE) © Primal Breath. Banner art:
Dethklok / Metalocalypse, used with permission of Brandon Small. See
[NOTICE.md](NOTICE.md).
