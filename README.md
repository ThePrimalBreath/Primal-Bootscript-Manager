<div align="center">

<h1><img src="assets/header.png" alt="Primal Bootscript Manager" width="820"></h1>

**Create and manage custom shell bootscripts from a WebUI, with success checks, logs, a bootloop guard and backups**

[![Release](https://img.shields.io/github/v/release/ThePrimalBreath/Primal-Bootscript-Manager?style=flat-square&labelColor=1f092e&color=3f6e17)](https://github.com/ThePrimalBreath/Primal-Bootscript-Manager/releases/latest)
[![Build](https://img.shields.io/github/actions/workflow/status/ThePrimalBreath/Primal-Bootscript-Manager/build.yml?style=flat-square&labelColor=1f092e)](https://github.com/ThePrimalBreath/Primal-Bootscript-Manager/actions/workflows/build.yml)
[![Downloads](https://img.shields.io/github/downloads/ThePrimalBreath/Primal-Bootscript-Manager/total?style=flat-square&labelColor=1f092e&color=3f6e17)](https://github.com/ThePrimalBreath/Primal-Bootscript-Manager/releases)
[![License](https://img.shields.io/github/license/ThePrimalBreath/Primal-Bootscript-Manager?style=flat-square&labelColor=1f092e&color=3f6e17)](LICENSE)

</div>

> [!CAUTION]
> Boot scripts run as root, and a bad one can cause a bootloop. Back up your data, know how to disable modules from your root manager's safe mode or recovery, and only run commands you understand. The built-in bootloop guard helps, but it cannot protect against everything.

<table align="center">
  <tr>
    <td align="center" width="50%"><img src="docs/screenshots/grid-home.png" alt="Main screen with the boot status card and the Standard and Post-boot boxes" width="260"><br><sub>Main screen</sub></td>
    <td align="center" width="50%"><img src="docs/screenshots/grid-editor.png" alt="Script editor with the last-boot card, name, stage and commands" width="260"><br><sub>Script editor</sub></td>
  </tr>
  <tr>
    <td align="center" width="50%"><img src="docs/screenshots/grid-success-check.png" alt="Choices for how the module checks that a script worked" width="260"><br><sub>Success checks</sub></td>
    <td align="center" width="50%"><img src="docs/screenshots/grid-bootloop-guard.png" alt="Bootloop guard settings" width="260"><br><sub>Bootloop guard</sub></td>
  </tr>
</table>

A bootscript creation and management module for KernelSU, Magisk and APatch. Manage every bootscript on your phone in one place, including ones placed by other modules or by hand, or create a new one and pick when it runs. At boot the module runs them, checks whether they worked and keeps logs you can read in the app.

## Features

- **Three boot stages:** super early (`post-fs-data`), standard (`service.sh`) and post-boot (boot completed), each with its own customizable time limits.
- **Success checks:** exit code, an output scan for error patterns, a read-back of what the script changed, or your own check command.
- **Per-script options:** time limit, retries, background mode, start delay, "only if the previous script worked" and wait-for conditions (SIM, network, unlock, storage, package manager, your own command).
- **Review panel:** flags syntax errors, reboots, destructive commands, download-and-run, hidden decoded code and reverse shells before you save.
- **Safety net:** bootloop guard, a `skip_all` emergency stop, trash with restore, and safety copies you can restore from Settings.
- **Logs and notifications:** per-script and per-boot logs with search, a last-boot card in the editor, and a boot summary notification.
- **Found on phone:** lists scripts in `post-fs-data.d` and `service.d` placed by hand or by other modules, and imports them after a safety check.
- **Extras:** backup and restore, single-script export and import, power menu, Action button modes, home-screen shortcut, five themes.

## Install

1. Download `primal-bootscript-manager-v1.1.zip` from [Releases](https://github.com/ThePrimalBreath/Primal-Bootscript-Manager/releases/latest).
2. Flash it in your root manager and reboot.
3. Open the WebUI:
   - **KernelSU:** tap the module's WebUI button.
   - **Magisk / APatch:** use a WebUI host such as WebUI X or MMRL and enable its advanced (exec) API for this module once.

Updating keeps your scripts, settings and logs. Before each update it also saves a safety copy of your scripts and settings. Just in case. Root managers that support `updateJson`, such as KernelSU Next, show an Update button on the module when a new version is out and download it from this repository. You can also check yourself in the app with **Settings > Updates**.

## Usage

A small useful script: open the WebUI, tap **+** on the **Post-boot** box, add this command and save. It makes window animations twice as fast.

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

## Contributing

Bug reports and ideas are welcome through the [issue forms](https://github.com/ThePrimalBreath/Primal-Bootscript-Manager/issues/new/choose). For building, linting and the test suite see [CONTRIBUTING](CONTRIBUTING.md). Changes are listed in the [CHANGELOG](CHANGELOG.md).

## License

Free to use with credit; derivative works must use the same license. [GPL-3.0](LICENSE) © Primal Breath, with an attribution term under section 7(b) set out in [NOTICE.md](NOTICE.md).

<div align="center">
<br>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/divider-dark.png">
  <img src="assets/divider-light.png" alt="" width="420">
</picture>
<br>
<a href="https://github.com/ThePrimalBreath">More from Primal Breath</a>
</div>
