#!/bin/sh
# Engine tests: data safety, bootloop guard and boot flow. Needs no phone: every test gets its own
# temporary data folder. Run all with `sh tests/engine.sh`, or one group with `sh tests/engine.sh guard`.
cd "$(dirname "$0")/.." || exit 1
E="$PWD/tests/engine.sh"
P="$PWD/module/bin/pbsr"
if [ $# = 0 ]; then
  O=$(mktemp -d); trap 'rm -rf "$O"' EXIT
  G="save trash snapshots settings found review guard post flow limits update"
  for g in $G; do (timeout 240 sh "$E" "$g" < /dev/null > "$O/$g" 2>&1; r=$?; [ $r = 124 ] && echo "FAIL $g: took too long" >> "$O/$g"; echo $r > "$O/$g.rc") & done; wait
  bad=0
  for g in $G; do cat "$O/$g"; [ "$(cat "$O/$g.rc")" = 0 ] || bad=1; done
  [ $bad = 0 ] && echo "ENGINE TESTS PASSED" || echo "ENGINE TESTS FAILED"
  exit $bad
fi
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
export BSR_ROOT="$T/data" BSR_BACKUP_DIR="$T/bk" BSR_MODDIR="$PWD/module" BSR_POST_GRACE=1 BSR_POST_SETTLE=1
mkdir "$T/bin" "$T/full"
printf '#!/bin/sh\n[ "$1" = sys.boot_completed ] && echo 1\nexit 0\n' > "$T/bin/getprop"
# Android's cmd and su: here `cmd` can be the Windows Command Prompt, which waits for typing for ever
for c in cmd su; do printf '#!/bin/sh\necho "not available in tests"\nexit 1\n' > "$T/bin/$c"; chmod +x "$T/bin/$c"; done
# a full disk: copies and writes come out empty and report an error
for c in cp cat; do printf '#!/bin/sh\necho "No space left on device" >&2\nexit 1\n' > "$T/full/$c"; done
chmod +x "$T/bin/getprop" "$T/full/cp" "$T/full/cat"; PATH="$T/bin:$PATH"; export PATH
D="$BSR_ROOT"; SC="$D/scripts"; ST="$D/state"; fails=0; G=$1
pb() { sh "$P" "$@" 2>/dev/null; }
full() { PATH="$T/full:$PATH" sh "$P" "$@" 2>/dev/null; }
b() { printf '%s' "$1" | base64 | tr -d '\n'; }
ok() { if [ "$1" = 0 ]; then echo "PASS $G: $2"; else echo "FAIL $G: $2"; fails=1; fi; }
is() { [ "$1" = "$2" ]; ok $? "$3 (got '$1')"; }
has() { case "$1" in *"$2"*) ok 0 "$3" ;; *) ok 1 "$3 (got '$1')" ;; esac; }
save() { pb save "$1" "$2" 1 "$(b "$1")" "$(b "$3")" 0 0 "${4:-0}" exit "" "" > /dev/null; } # id stage body [bg]
st() { sed -n 's/^STATE=//p' "$ST/$1.state"; }
en() { sed -n 's/^ENABLED=//p' "$SC/$1.conf"; }
pb init > /dev/null

case "$G" in
save)
  save a post 'echo one'; cp "$SC/a.sh" "$T/a"
  has "$(full save a post 1 "$(b a)" "$(b 'echo two')")" ERR 'a save on a full disk says so'
  cmp -s "$SC/a.sh" "$T/a"; ok $? 'and leaves the old script as it was'
  has "$(full sign a)" ERR 'signing on a full disk says so'; cmp -s "$SC/a.sh" "$T/a"; ok $? 'and leaves the script as it was'
  body='echo hi


# my last note'
  save c post "$body"; is "$(pb get c | base64 -d)" "$body" 'a script that ends in a comment keeps it'
  has "$(pb save d post 1 "$(b d)" 'ZWNob')" ERR 'damaged text is refused'
  { i=0; while [ $i -lt 2500 ]; do echo "echo line number $i of a long script"; i=$((i + 1)); done; } > "$T/long"
  pb save l post 1 "$(b l)" "$(head -n 2000 "$T/long" | base64 | tr -d '\n')" > /dev/null
  pb get l | base64 -d > "$T/got"; head -n 2000 "$T/long" | cmp -s - "$T/got"; ok $? 'a long script is saved whole'
  ;;
trash)
  save a post 'echo one'
  has "$(full delete a)" ERR 'a delete that cannot be trashed says so'; [ -s "$SC/a.sh" ]; ok $? 'and keeps the script'
  pb delete a > /dev/null; t=$(ls "$D/trash"); has "$(full trash restore "$t")" ERR 'a restore that fails says so'; [ -s "$D/trash/$t/script.sh" ]; ok $? 'and keeps the trashed copy'
  : > "$D/trash/.seq"; save b post 'echo two'; pb delete b > /dev/null
  grep -q 'echo one' "$D/trash/$t/script.sh"; ok $? 'losing the counter does not overwrite older trash'
  has "$(pb trash restore "$t")" OK 'restore works'; is "$(pb get a | base64 -d)" 'echo one' 'with the right text'
  save o post 'echo'; rm "$SC/o.sh"; pb delete o > /dev/null; [ ! -f "$SC/o.conf" ]; ok $? 'a script without its file can be deleted'
  ;;
snapshots)
  save a post 'echo one'; for i in 1 2 3 4 5; do pb snapshot create update > /dev/null; done
  save b post 'echo two'
  has "$(pb snapshot restore 1)" OK 'the oldest safety copy can be restored'
  [ -s "$SC/a.sh" ] && [ ! -f "$SC/b.sh" ]; ok $? 'and brings back exactly its scripts'
  n=$(ls "$D/snapshots" | wc -l); has "$(full snapshot create update)" ERR 'a copy that fails says so'
  is "$(ls "$D/snapshots" | wc -l)" "$n" 'and is not listed'
  has "$(full snapshot restore 3)" ERR 'a restore that fails says so'; [ -s "$SC/a.sh" ]; ok $? 'and keeps the scripts'
  : > "$D/snapshots/.seq"; r=$(pb snapshot create update); [ -d "$D/snapshots/${r#OK|}" ]; ok $? 'losing the counter does not drop the new copy'
  mkdir -p "$D/.restore"; mv "$SC" "$D/.restore/replaced"; pb init > /dev/null; [ -s "$SC/a.sh" ]; ok $? 'a restore cut off half way is put right'
  ;;
settings)
  (for i in 1 2 3 4 5; do pb settings set TRASH_DAYS 7; done) > /dev/null & (for i in 1 2 3 4 5; do pb settings set LOG_KEEP_DAYS 9; done) > /dev/null; wait
  is "$(grep -c -v -E '^[A-Z_]+=[0-9]+$' "$D/settings.conf")" 0 'settings saved at the same time stay readable'
  has "$(cat "$D/settings.conf")" 'TRASH_DAYS=7' 'and none is lost'; has "$(cat "$D/settings.conf")" 'LOG_KEEP_DAYS=9' 'and none is lost'
  has "$(pb settings set WAIT_MASK 08)" ERR 'a number that would stop the stage is refused'
  has "$(pb pat set err "$(b 'foo(')")" ERR 'a broken error pattern is refused'; has "$(pb pat set err "$(b 'foo')")" OK 'a good one is saved'
  mkdir "$D/skip_all"; rmdir "$D/skip_all"; has "$(pb all disable)" OK 'pause works'; [ -f "$D/skip_all" ]; ok $? 'and is on disk'
  has "$(pb savelog "$(b 'log..1')" "$(b x)" new)" 'log.1' 'a saved log gets a name that can be opened'
  ;;
found)
  # the engine only touches Android's boot folders, so this runs the save step they share
  sed -n '/^cmd=\$1/,$!p' "$P" > "$T/lib.sh"
  i=0; while [ $i -lt 4200 ]; do echo "echo line number $i of a found script"; i=$((i + 1)); done > "$T/big.sh"
  sh -c '. "$1"; init_dirs; sig_split "$2"; cmd_save big standard 0 Qg== "$(b64enc < "$SG_BODY")" 0 0 0 exit "" ""' x "$T/lib.sh" "$T/big.sh" > /dev/null 2>&1
  sh -c '. "$1"; sig_split "$2"; cat "$SG_BODY"' x "$T/lib.sh" "$SC/big.sh" > "$T/big.out" 2>/dev/null
  cmp -s "$T/big.sh" "$T/big.out"; ok $? 'a found script over 128 KB is imported whole'
  is "$(en big)" 0 'and stays off when it was off'
  ;;
review)
  has "$(pb review "$(b 'rm -rf /data')" post)" 'F|danger' 'a dangerous command is found'
  rm -rf "$ST"; : > "$ST"; r=$(pb review "$(b 'rm -rf /data')" post); case "$r" in OK*) ok 1 'a check that cannot run must not say OK' ;; *) ok 0 'a check that cannot run does not say OK' ;; esac
  ;;
guard)
  save aa standard 'echo a'; save bb standard 'echo b'; pb settings set GUARD_ACTION 1 > /dev/null
  crash() { pb boot early; echo "$1" > "$ST/current"; } # the phone goes down while this script runs
  crash aa; crash aa; pb boot early; is "$(en aa)" 0 'the crashing script is switched off'; is "$(en bb)" 1 'the other one is not'
  echo bb > "$ST/current"; crash bb; crash bb
  is "$(sed -n 's/^ACTION=//p' "$ST/guard_tripped")" 0 'a second loop ends in safe mode'
  pb guard clear > /dev/null; is "$(cat "$ST/attempts")" 0 'clear resets the counter'
  rm "$ST/attempts"; mkdir "$ST/attempts"; save e early "echo ran > '$T/ran'"; pb boot early
  [ ! -f "$T/ran" ]; ok $? 'without a working counter nothing runs'
  ;;
post)
  save p post 'echo p'
  crash() { pb boot early; echo 0 > "$ST/attempts"; echo $((${1} + 1)) > "$ST/post_attempts"; echo p > "$ST/current"; }
  crash 0; crash 1; pb boot early; [ -f "$ST/guard_tripped" ]; ok $? 'crashes in the post stage trip the guard'
  pb guard clear > /dev/null; for i in 1 2 3; do pb boot early; pb boot post; sleep 2; done
  [ ! -f "$ST/guard_tripped" ]; ok $? 'good boots do not'; is "$(cat "$ST/post_attempts")" 0 'and leave the counter at 0'
  is "$(st p)" ok 'the script ran'
  ;;
flow)
  save q post 'echo quick' 1; save slow standard 'sleep 6; echo done'
  pb boot early; pb boot service & sleep 2; pb boot post; r=$(st slow); wait
  [ "$r" != error ]; ok $? "a slow standard script is not called failed while it runs (was '$r')"; is "$(st slow)" ok 'and is checked when it ends'
  i=0; while [ -f "$ST/q.pid" ] && [ $i -lt 60 ]; do sleep 1; i=$((i + 1)); done; sleep 1
  is "$(st q)" ok 'a quick background script keeps its result'
  if [ -r /proc/sys/kernel/random/boot_id ]; then
    echo BOOTID=other > "$ST/boot.conf"; mkdir -p "$ST/post.lock"; : > "$T/n"; save n post "echo x >> '$T/n'"; pb boot post
    is "$(wc -l < "$T/n" | tr -d ' ')" 1 'the post stage runs without the early hook (late load)'
  fi
  sed -n '/^cmd=\$1/,$!p' "$P" > "$T/lib.sh"
  sh -c '. "$1"; init_dirs; state_write q running "" 1 "" 0 0 0 x 1; _n=0
    eval "real_$(sed -n "/^load_state() {/,/^}/p" "$1")"
    load_state() { real_load_state "$@"; _r=$?; _n=$((_n + 1)); [ $_n = 1 ] && state_write q ran 0 1 2 0 0 0 x 1; return $_r; }
    evaluate q final' x "$T/lib.sh" > /dev/null 2>&1
  is "$(st q)" ok 'a result that arrives during the final check is kept'
  mkdir -p "$D/.migrating"; pb boot early; [ ! -d "$D/.migrating" ]; ok $? 'a leftover migration lock is cleared'
  ;;
limits)
  save loud post 'yes 0123456789012345678901234567890123456789'
  BSR_RUN_LOG_MAX=1000000 pb run loud > /dev/null
  is "$(st loud)" error 'a script that floods its log is stopped'; [ "$(wc -c < "$D/logs/loud.log")" -lt 2000000 ]; ok $? 'and the log is trimmed'
  printf '#!/bin/sh\n[ "$1" = get ] && echo 2\nexit 0\n' > "$T/bin/settings"; chmod +x "$T/bin/settings"
  pb save rb post 1 "$(b rb)" "$(b 'settings put global foo 1
if false; then
settings put global bar 9
fi
settings put global foo 2 tag default')" 0 0 0 auto "" "" > /dev/null
  has "$(pb run rb)" 'R|ok' 'read-back judges only the last value that was really set'
  ;;
update)
  # what root managers read to offer an update; a mistake here cuts everyone off from new versions
  J="$BSR_MODDIR/update.json"; M="$BSR_MODDIR/module.prop"; R=ThePrimalBreath/Primal-Bootscript-Manager
  j() { sed -n "s/.*\"$1\": *\"*\([^\",]*\).*/\1/p" "$J"; }; m() { sed -n "s/^$1=//p" "$M"; }
  is "$(m updateJson)" "https://raw.githubusercontent.com/$R/main/module/update.json" 'module.prop points to the update file on GitHub'
  is "$(j version)" "$(m version)" 'both files name the same version'; is "$(j versionCode)" "$(m versionCode)" 'and the same version code'
  is "v$(pb version)" "$(m version)" 'and so does the engine'
  V=$(m version); is "$(j zipUrl)" "https://github.com/$R/releases/download/$V/primal-bootscript-manager-$V.zip" 'the download is the zip of that release'
  is "$(j changelog)" "https://raw.githubusercontent.com/$R/main/CHANGELOG.md" 'the changelog link is right'
  grep -q "^## \[${V#v}\]" CHANGELOG.md; ok $? 'and the changelog has an entry for it'
  export BSR_UPDATE_DIR="$T/upd"
  is "$(pb update info)" "U|$(m versionCode)|$V||" 'info gives the installed version'
  mkdir "$T/upd"; printf 'version=v9.9|x\r\nversionCode=99\r\n' > "$T/upd/module.prop"
  is "$(pb update info)" "U|$(m versionCode)|$V|99|v9.9x" 'and an update that waits for a reboot'
  printf '#!/bin/sh\necho "$@" > "%s/am.txt"\necho "Starting: Intent"\n' "$T" > "$T/bin/am"; chmod +x "$T/bin/am"
  is "$(pb update open)" OK 'open starts the browser'; has "$(cat "$T/am.txt")" "https://github.com/$R/releases/latest" 'on the download page'
  printf '#!/bin/sh\necho "Error: Activity not started, unable to resolve Intent"\n' > "$T/bin/am"
  has "$(pb update open)" 'ERR|' 'a phone without a browser is reported'
  ;;
esac
exit $fails
