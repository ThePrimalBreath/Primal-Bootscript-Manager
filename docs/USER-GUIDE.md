# User guide

The full reference for Primal Bootscript Manager. Start with the [README](../README.md) for install and a first script.

## The three boxes

| Box                                                                                 | Runs                                  | Notes                                                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Super early boot (hidden until switched on in Settings, or until a script is in it) | `post-fs-data`, before Android starts | Blocks boot. KernelSU and APatch stop this stage after about 10 seconds, so the box gets a short budget (8 s at most). Avoid `settings`, `pm`, `cmd` and the network. Use `resetprop -n`, not `setprop`. You are warned each time you move a script in. |
| Standard                                                                            | `service.sh` (late start)             | Runs alongside the rest of boot. Android services may not be ready.                                                                                                                                                                                          |
| Post-boot                                                                           | the manager's boot-completed stage    | Android has finished booting. Most scripts belong here. If the manager doesn't run the stage, a fallback in `service.sh` starts it after 5 s.                                                                                                                |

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

## Trash and safety copies

Deleted scripts go to the trash (7 days by default, adjustable) with Undo and
restore.

Before each update, restore and replacing import, the module saves a safety copy
of your scripts, settings, error patterns and theme (the newest 5 are kept).
They are listed under Settings > Backup & restore > Safety copies. Restore puts
everything back the way it was; your current setup is saved as a new safety copy
first, so a restore can be undone. Long-press a safety copy to delete it.

## Updates

Settings > Updates > Check for updates asks GitHub for the newest version. If
there is one, it lists what changed and opens the download page for you. If you
installed an update but haven't rebooted yet, it says so. Nothing is contacted
until you tap the button.

Your root manager can also update the module by itself: KernelSU Next and other
managers that read `updateJson` show Update on the module when a new version is
out, and download it from GitHub. The module has to be switched on for that.

## Logs

`/data/adb/primal-bootscript-manager/logs`: the current boot, earlier boots, a trace log
and logs you paste in. The viewer has search, errors-only, Next error, Copy and
Export (to `/sdcard/Backups/PrimalBootscriptManager/logs`). Retention is in
Settings. If the clock isn't set yet at early boot, times show as `boot+Ns` and
are fixed once the clock arrives.

## Boot summary notification

After the post-boot stage a notification summarises the boot (or only failures,
or nothing). It is posted from the root shell, so some ROMs refuse it. Settings
has a test button that says which method worked. Your own
`/data/adb/primal-bootscript-manager/notify.sh` is called with a title and text and takes
priority.

## Bootloop guard

If the phone doesn't finish booting, the guard counts it. After the number of
failed boots you set (default 2, up to 5) it steps in for the stages you choose:
safe mode (skip those scripts until you tap Resume), switch off the script that
was running, or switch off every script in scope. If it switched scripts off and
the phone still doesn't boot, the next trip is safe mode.

With "All stages" (the default) it also counts boots that crash or restart while
the post-boot scripts run, or within 30 seconds after. A script that restarts the
phone later than that, or a background script with a longer delay, isn't caught.

**Emergency stop without the app:** create an empty file
`/data/adb/primal-bootscript-manager/skip_all` (recovery or adb). No scripts run until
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
/data/adb/modules/primal-bootscript-manager/   the module (engine: bin/pbsr, WebUI: webroot/)
/data/adb/primal-bootscript-manager/
  scripts/   one .sh and .conf per script
  state/     last results, guard counter, locks
  logs/      boot.log, trace.log, <script>.log, boots/<epoch>/, saved/
  trash/  snapshots/  settings.conf  error-patterns.txt  skip_all (optional)
```

Uninstalling removes logs and state, keeps your scripts and settings, and leaves
them paused so nothing runs by surprise; reinstall and tap Enable all. (Settings
has a "wipe on uninstall" switch.) Delete `/data/adb/primal-bootscript-manager` to
remove everything.

## Command line

The engine works without the WebUI:
`su -c "sh /data/adb/modules/primal-bootscript-manager/bin/pbsr status"`.
Others: `list`, `run <id>`, `verify`, `logs`, `settings get`, `guard info`,
`action <mode>`.

## Module banner

`banner.jpg` (set by the `banner=` line in `module.prop`) is shown on the module card by managers that support it. On KernelSU
managers (they dim it) the installer swaps in a brighter copy; other managers keep
the original.
