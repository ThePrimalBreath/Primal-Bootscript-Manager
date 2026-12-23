#!/system/bin/sh
# Install-time script, sourced by the Magisk, KernelSU and APatch installers.
# Output uses ui_print only (plain ASCII, no animation) so it looks the same in every manager.

SKIPUNZIP=0

pr() { ui_print "$1"; }
art() { while IFS= read -r _l; do ui_print "$_l"; done; }

# ---- what is being replaced
_new="$(grep "^version=" "$MODPATH/module.prop" | cut -d= -f2)"
_old=""
[ -f /data/adb/modules/primal-bootscript-manager/module.prop ] && _old="$(grep "^version=" /data/adb/modules/primal-bootscript-manager/module.prop | cut -d= -f2)"
# One-time move from the old module id "primal-bootscript" (renamed to primal-bootscript-manager).
# The data folder is copied (the old one stays as a fallback) and the old module is removed at the next reboot,
# so the same scripts never run twice.
_oldmod=/data/adb/modules/primal-bootscript
_moved=0
_movefail=0
_od=/data/adb/primal-bootscript
_nd=/data/adb/primal-bootscript-manager
# .moved marks data that was already taken over, so it cannot come back after a wipe
if [ -d "$_od" ] && [ ! -d "$_nd" ] && [ ! -f "$_od/.moved" ]; then
  rm -rf "$_nd.partial"
  if cp -a "$_od" "$_nd.partial" 2>/dev/null && mv "$_nd.partial" "$_nd"; then _moved=1; touch "$_od/.moved" 2>/dev/null
  else rm -rf "$_nd.partial"; _movefail=1; fi
fi
# Stop before anything is created: a new data folder would keep the next install from trying again.
[ "$_movefail" = 0 ] || abort "Could not copy your scripts from the old module (storage full?). Nothing was changed. Free some space and install again."
_oldgone=0
if [ -d "$_oldmod" ]; then
  [ -z "$_old" ] && [ -f "$_oldmod/module.prop" ] && _old="$(grep "^version=" "$_oldmod/module.prop" | cut -d= -f2)"
  touch "$_oldmod/remove" 2>/dev/null && _oldgone=1
fi
_data=0
[ -d /data/adb/primal-bootscript-manager/scripts ] && _data=1

# ---- device and root manager
_model="$(getprop ro.product.model 2>/dev/null)"; [ -n "$_model" ] || _model="unknown"
_and="$(getprop ro.build.version.release 2>/dev/null)"; [ -n "$_and" ] || _and="?"
_sdk="$(getprop ro.build.version.sdk 2>/dev/null)"; [ -n "$_sdk" ] && _and="$_and (API $_sdk)"
if [ "$KSU" = "true" ]; then
  _root="KernelSU ${KSU_VER:-}"
elif [ "$APATCH" = "true" ]; then
  _root="APatch ${APATCH_VER:-}"
else
  _root="Magisk ${MAGISK_VER:-}"
fi

pr " "; pr " "; pr " "; pr " "; pr " "; pr " "
art <<'PBSM_ART'
             P R I M A L
         B O O T S C R I P T
            M A N A G E R
     ----------------------------

        .
        .  .
        ......         .   .
         ::..    .   .  . ..
         .::.   ..... .. :.   .....
    ... ..:. .  .::.....:. .   .... .
   ......:...    ::::..~....    :: .
    ....:....     ::.:~....:....:..
     ..----..     ~::~::....::.:..
     .|    |. .  ~::~~:~...---...
    .:|    |:...^~:^:~^~~./   /.
   . .\    \...^~:~^:~^^~^|   |.
...  ..|    |.^~~~~^~~^^^^|   |.
..   ::|    |^^~^^~~^~~^^/   /.:
. .. .:\    \  .-.  .-.  |   |:     .
.   ... |    |/   \/   \ |   |.    . .
   .... |    ||   ||   |/   /...    :
.:  ... \    \|   ||   ||   | .. :~:::
.. ..:~. |    |   ||   ||   |..  ~^:~~
::: :~ :|     |   || _.-'.  |..~~^^~ ~
 : :~...|     |  _.-'    )  | ~:~^^^~~
  :~  :.|    _.-'        )  |~^~^^^^^^
~~^    :|_.-'        _.-''  | ^~~^^^^^
~^     .|        _.-'       |^~^^^^^^^
^^      |    _.-'           |^^^^^^^^^
^^^    .\_.-'               /^^^^^^^^^
^  ^ . ^ \__|           |__/ ^^  ^ ^^^
   ^  ^ ^  :|           |. :  ^^^ ^^
   ^^^ ^^^^ '-----------'  ^^^^ ^ ^ ^
PBSM_ART
pr " "
pr "  Device : $_model"
pr "  Android: $_and"
pr "  Root   : $_root"
pr " "

set_perm_recursive "$MODPATH" 0 0 0755 0644
set_perm "$MODPATH/bin/pbsr" 0 0 0755
set_perm "$MODPATH/post-fs-data.sh" 0 0 0755
set_perm "$MODPATH/service.sh" 0 0 0755
set_perm "$MODPATH/boot-completed.sh" 0 0 0755
set_perm "$MODPATH/action.sh" 0 0 0755
set_perm "$MODPATH/uninstall.sh" 0 0 0755

# KernelSU managers dim the module banner, so they get a brighter copy of it. Other managers keep the original.
if [ "$KSU" = "true" ] && [ -f "$MODPATH/banner-ksu.jpg" ]; then
  mv -f "$MODPATH/banner-ksu.jpg" "$MODPATH/banner.jpg"
else
  rm -f "$MODPATH/banner-ksu.jpg"
fi

# Safety backup of scripts and settings before this version takes over, then create/keep the data folder.
_bk=0
if [ "$_data" = 1 ]; then
  sh "$MODPATH/bin/pbsr" snapshot create update >/dev/null 2>&1 && _bk=1
fi
sh "$MODPATH/bin/pbsr" init >/dev/null 2>&1

[ "$_moved" = 1 ] && pr "  - Moved your data from the old module id"
[ "$_oldgone" = 1 ] && pr "  - Old module (primal-bootscript) removed on reboot"
[ "$_data" = 1 ] && pr "  - Kept your data (scripts, logs)" || pr "  - Created your data folder"
[ "$_bk" = 1 ] && pr "  - Safety backup saved"
if [ -n "$_old" ] && [ "$_old" != "$_new" ]; then
  pr "  - Updated $_old -> $_new"
elif [ -n "$_old" ]; then
  pr "  - Reinstalled $_new"
else
  pr "  - Installed $_new"
fi
if [ -f "$_nd/paused_by_uninstall" ] && [ -f "$_nd/skip_all" ]; then
  pr "  - Your scripts are PAUSED (left over from an"
  pr "    uninstall). Open the WebUI, tap Enable all."
fi
pr " "
pr "  Done. Reboot to start."
