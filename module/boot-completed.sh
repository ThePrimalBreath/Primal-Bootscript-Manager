#!/system/bin/sh
# Runs when Android reports boot completed (KernelSU's boot-completed stage).
# This is what starts the post-boot stage. Managers without this stage are
# covered by a fallback in service.sh.
MODDIR=${0%/*}
sh "$MODDIR/bin/pbsr" boot post
