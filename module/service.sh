#!/system/bin/sh
# Standard stage (late_start). Afterwards it waits for boot to finish; the post-boot
# stage itself is started by boot-completed.sh, and only if that never fires (a
# manager without that stage) does this script start it after a short grace period.
MODDIR=${0%/*}
sh "$MODDIR/bin/pbsr" boot service
