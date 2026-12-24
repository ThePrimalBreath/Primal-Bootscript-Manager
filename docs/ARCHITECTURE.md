# Architecture

## Engine: `module/bin/pbsr`

One POSIX `sh` file. Hook scripts (`post-fs-data.sh`, `service.sh`,
`boot-completed.sh`, `action.sh`) only call `sh bin/pbsr boot <stage>` or
`sh bin/pbsr action`. The WebUI calls the same file through `ksu.exec`.

State lives outside the module, in `/data/adb/primal-bootscript-manager`:

| Path                           | Contents                                                     |
| ------------------------------ | ------------------------------------------------------------ |
| `scripts/<id>.sh`, `<id>.conf` | script body and its options                                  |
| `state/`                       | last results, bootloop counter, locks                        |
| `logs/`                        | `boot.log`, `trace.log`, per-script logs, `boots/`, `saved/` |
| `trash/`, `snapshots/`         | deleted scripts, safety backups                              |
| `settings.conf`, `ui.conf`     | settings and appearance                                      |
| `skip_all`                     | emergency stop: no script runs while it exists               |

Environment overrides used by the tests: `BSR_ROOT`, `BSR_BACKUP_DIR`,
`BSR_MODDIR`, `BSR_UPDATE_DIR`.

## WebUI: `module/webroot`

No framework and no build step. `index.html` loads the scripts in `js/` in
order; they share one global scope (classic scripts, `'use strict'`).

| File                                                         | Role                                    |
| ------------------------------------------------------------ | --------------------------------------- |
| `config.js`                                                  | constants, setting keys, font loading   |
| `util.js`, `backend.js`, `state.js`                          | helpers, `pbsr` calls, shared state `S` |
| `nav.js`                                                     | pages and the Android back stack        |
| `home.js`, `editor.js`, `logs.js`, `settings.js`, `found.js` | pages                                   |
| `updates.js`                                                 | update check against GitHub             |
| `themes.js`, `menus.js`                                      | theming, popup menus, power menu        |
| `actions.js`                                                 | `data-act` click/input dispatch         |
| `main.js`                                                    | start-up                                |

`font.js` holds the embedded title font; without it the UI falls back to the
system font.

## Boot flow

`post-fs-data` (early, blocking, short budget) -> `service` (late start) ->
`boot-completed` (post). The bootloop guard counts boots that never reach the
post stage and can pause scripts.
