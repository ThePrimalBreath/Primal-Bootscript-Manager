#!/system/bin/sh
# Super-early stage. Runs before the system starts and blocks boot while it
# runs, so Primal Bootscript Manager gives this stage a short total time budget and
# every script a time limit. Create /data/adb/primal-bootscript-manager/skip_all (for example
# from recovery) to make every stage skip all scripts.
MODDIR=${0%/*}
sh "$MODDIR/bin/pbsr" boot early
