#!/usr/bin/env bash
# Runs the built app with SEGMENTO_TEST=1 (js/selftest.js) and fails unless it reaches the end.
set -u
mkdir -p dist/ci/trial; log=dist/ci/trial/selftest.txt
app=src-tauri/target/release/segmento
[ -f "$app.exe" ] && app="$app.exe"
run=(); [ "$(uname)" = Linux ] && run=(xvfb-run -a)
export SEGMENTO_TEST=1
${run[@]+"${run[@]}"} "$app" > "$log" 2>&1 &
pid=$!
for _ in $(seq 90); do grep -q "\[selftest\] \(done\|error\)" "$log" && break; kill -0 $pid 2>/dev/null || break; sleep 1; done
sleep 2; kill $pid 2>/dev/null
cat "$log"
grep -q "\[selftest\] done: ok" "$log" && ! grep -q "\[selftest\] error" "$log"
