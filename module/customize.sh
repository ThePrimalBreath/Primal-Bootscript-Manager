#!/system/bin/sh
# Install-time script, sourced by the Magisk, KernelSU and APatch installers.
# Output uses ui_print only (plain ASCII, no animation) so it looks the same in every manager.

SKIPUNZIP=0

pr() { ui_print "$1"; }
art() { while IFS= read -r _l; do ui_print "$_l"; done; }

# ---- what is being replaced
_new="$(grep "^version=" "$MODPATH/module.prop" | cut -d= -f2)"
_old=""
[ -f /data/adb/modules/primal-bootscript/module.prop ] && _old="$(grep "^version=" /data/adb/modules/primal-bootscript/module.prop | cut -d= -f2)"
_data=0
[ -d /data/adb/primal-bootscript/scripts ] && _data=1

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

[ "$_data" = 1 ] && pr "  - Kept your data (scripts, logs)" || pr "  - Created your data folder"
[ "$_bk" = 1 ] && pr "  - Safety backup saved"
if [ -n "$_old" ] && [ "$_old" != "$_new" ]; then
  pr "  - Updated $_old -> $_new"
elif [ -n "$_old" ]; then
  pr "  - Reinstalled $_new"
else
  pr "  - Installed $_new"
fi
if [ -f /data/adb/primal-bootscript/paused_by_uninstall ]; then
  pr "  - Your scripts are PAUSED (left over from an"
  pr "    uninstall). Open the WebUI, tap Enable all."
fi
pr " "
pr "  Done. Reboot to start."
