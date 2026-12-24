# Contributing

## Layout

```
module/        everything that ships inside the flashable zip
  bin/pbsr     the engine (POSIX sh)
  webroot/     the WebUI (plain HTML/CSS/JS, no build step)
tests/         engine and UI tests (Node + Playwright)
tools/         build.sh (make the zip), lint.sh
docs/          user guide, architecture notes, screenshots
```

## Build

```sh
tools/build.sh          # -> dist/primal-bootscript-manager-<version>.zip
```

Files in a git-ignored `private/` folder (`font.js`, `banner.jpg`,
`banner-ksu.jpg`) are optional local overrides copied over the shipped ones.

## Check

```sh
tools/lint.sh           # eslint on the WebUI, `sh -n` on every shell script
npm install --no-save playwright && npx playwright install chromium
node tests/run.js       # runs the engine for real in a temp dir, drives the UI
```

## Rules

- Shell code is POSIX `sh` only: no bashisms, no `local`, no awk. It must work
  on every Android shell and root manager.
- The WebUI talks to the device only through `sh bin/pbsr <command>`.
- The `.js` files in `module/webroot/js` are classic scripts sharing one global
  scope, loaded in the order listed in `index.html`.
- Format with `prettier --write "module/webroot/**/*.{js,css,html}"`.

## Commits and releases

- Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `chore:`.
- To release: raise `version` and `versionCode` in `module/module.prop`, match them in `module/update.json` (including the zip name in `zipUrl`), add the version to `CHANGELOG.md`, commit, then push **only** a tag equal to the version (for example `git push origin v1.1`). Push `main` after the release is published: root managers read `update.json` from `main`, and would offer a zip that does not exist yet.
- The Release workflow checks that the tag, `module.prop` and `update.json` agree, builds the zip, and publishes it with a `.sha256` file. It refuses to replace a version that is already released.
