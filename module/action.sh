#!/system/bin/sh
# Runs when you tap the Action button on the module (Magisk 28+, KernelSU, KernelSU Next, APatch).
# What it does is chosen in the manager: Settings > Action button. Default: health report.
MODDIR=${0%/*}
sh "$MODDIR/bin/pbsr" action
