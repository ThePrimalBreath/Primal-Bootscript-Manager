#!/system/bin/sh
# Runs when the module is removed (the root manager runs it at the next reboot).
# Settings > "Wipe data on uninstall" decides what happens to /data/adb/primal-bootscript-manager:
#   on:  everything there is deleted (scripts, settings, logs).
#   off (default): scripts and settings are kept but PAUSED (skip_all), so a later
#        reinstall starts with every script off until you tap "Enable all scripts".
# Backups in /sdcard/Backups/PrimalBootscriptManager are never touched.
D=/data/adb/primal-bootscript-manager
if grep -q '^WIPE_ON_UNINSTALL=1' "$D/settings.conf" 2>/dev/null; then
  rm -rf "$D"
else
  rm -rf "$D/logs" "$D/state"
  [ -d "$D" ] && { : > "$D/skip_all"; : > "$D/paused_by_uninstall"; }
fi
