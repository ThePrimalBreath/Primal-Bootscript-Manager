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

<p align="center">
  <img src="docs/screenshots/home.png" alt="Main screen with the boot status card and the Standard and Post-boot boxes" width="240">
  <img src="docs/screenshots/edit-script.png" alt="Script editor with command rows and success check choices" width="240">
  <img src="docs/screenshots/settings-bootloop-guard.png" alt="Bootloop guard settings" width="240">
</p>

A module for KernelSU, KernelSU Next, Magisk and APatch. You paste a script, pick when it runs, and the module runs it at boot, checks whether it worked and keeps logs you can read in the app. Failures are marked red, verified successes green.

## Features

- **Three boot stages:** super early (`post-fs-data`), standard (`service.sh`) and post-boot (boot completed), each with its own time limits.
- **Success checks:** exit code, an output scan for error patterns, a read-back of what the script changed, or your own check command.
- **Per-script options:** time limit, retries, background mode, start delay, "only if the previous script worked" and wait-for conditions (SIM, network, unlock, storage, package manager, your own command).
- **Review panel:** flags syntax errors, reboots, destructive commands, download-and-run, hidden decoded code and reverse shells before you save.
- **Safety net:** bootloop guard, a `skip_all` emergency stop, trash with restore, and automatic safety backups on every update.
- **Logs and notifications:** per-script and per-boot logs with search, a last-boot card in the editor, and a boot summary notification.
- **Found on phone:** lists scripts in `post-fs-data.d` and `service.d` placed by hand or by other modules, and imports them after a safety check.
- **Extras:** backup and restore, single-script export and import, power menu, Action button modes, home-screen shortcut, five themes.

## Install

1. Download `primal-bootscript-manager-v1.0.zip` from [Releases](https://github.com/ThePrimalBreath/Primal-Bootscript-Manager/releases/latest).
2. Flash it in your root manager and reboot. The install screen shows your device, root manager and what was kept.
3. Open the WebUI:
   - **KernelSU / KernelSU Next:** tap the module's WebUI button.
   - **Magisk / APatch:** use a WebUI host such as WebUI X or MMRL and enable its advanced (exec) API for this module once.

Updating keeps your scripts, settings and logs, and saves a safety backup first (the last 5 are kept). Root managers that support `updateJson` offer new versions automatically.

## Usage

The smallest useful script: open the WebUI, tap **+** on the **Post-boot** box, add this command and save. It makes window animations twice as fast.

```sh
settings put global window_animation_scale 0.5
```

After the next reboot the script shows green **Verified**, because the module reads the setting back to confirm it changed. Tap the script to see its last-boot result and log.

The engine also works without the WebUI:

```sh
su -c "sh /data/adb/modules/primal-bootscript-manager/bin/pbsr status"
```

Everything else (the three stages in detail, the editor, logs, the guard, backups, the Action button, where files live) is in the [user guide](docs/USER-GUIDE.md). How the code fits together is in [ARCHITECTURE](docs/ARCHITECTURE.md).

## Limitations

- Developed and tested on KernelSU Next. Magisk and APatch use the same module format and should work, but have had less testing. Reports from other setups are welcome.
- The super early stage is limited to about 9 seconds in total, because root managers stop `post-fs-data` after 10.
- Notification rights, safe-mode and recovery reboots, file pickers and home-screen shortcuts depend on the ROM and the WebUI host.
- Magisk's documentation doesn't mention a boot-completed stage, so post-boot scripts there may start from the `service.sh` fallback (about 5 seconds later).

## Contributing

Bug reports and ideas are welcome through the [issue forms](https://github.com/ThePrimalBreath/Primal-Bootscript-Manager/issues/new/choose). For building, linting and the test suite see [CONTRIBUTING](CONTRIBUTING.md). Changes are listed in the [CHANGELOG](CHANGELOG.md).

## Credits

- Author: Primal Breath.
- Banner art: Dethklok / Metalocalypse, used with permission of Brandon Small.
- Title font included with permission.

Details are in [NOTICE.md](NOTICE.md).

## License

Free to use with credit; derivative works must use the same license. [GPL-3.0](LICENSE) © Primal Breath, with an attribution term under section 7(b) set out in [NOTICE.md](NOTICE.md).
