#!/usr/bin/env bash
# Opens a document in the installed .deb, sends real keys, takes pictures, closes the window: the app must end.
# Needs a session bus of its own (dbus-run-session): on the runner's, GTK waits 30 s for a desktop that is not there.
set -ux
out=dist/ci/trial; mkdir -p "$out"
sudo apt-get install -y ./dist/ci/packages/*.deb >/dev/null || exit 1
xdg-mime query filetype docs/refactoring/U2-zone.oc
openbox > "$out/openbox.txt" 2>&1 & sleep 1
cp docs/refactoring/U2-zone.oc /tmp/prova.oc
shot() { import -window root "$out/$1.png"; }
visible() { xdotool search --onlyvisible --name '^prova' 2>/dev/null | tail -1; }
waitwin() { for _ in $(seq 40); do [ -n "$(visible)" ] && return 0; sleep .5; done; echo "no visible window"; xwininfo -root -tree; ps aux | grep -iE "segmento|webkit" | head; return 1; }
bad=0
segmento /tmp/prova.oc > "$out/app.txt" 2>&1 & pid=$!
waitwin || bad=1
sleep 4; shot 1-open; w=$(visible)
xdotool getwindowgeometry "$w"
xdotool windowactivate --sync "$w"; sleep 1; xdotool key ctrl+a; sleep 1; shot 2-ctrl-a-before-click
xdotool mousemove 600 700 click 1; sleep 1; xdotool key ctrl+a; sleep 1; shot 2-ctrl-a
xdotool key ctrl+comma; sleep 1; shot 3-settings
xdotool key Escape; sleep 1; xdotool key alt+F4; sleep 4; shot 4-close
if kill -0 $pid 2>/dev/null; then echo "the app is still running after closing its window"; kill $pid; bad=1; fi
same() { cmp -s "$out/$1.png" "$out/$2.png" && { echo "$3 changed nothing on the screen"; bad=1; }; }
same 1-open 2-ctrl-a-before-click 'Ctrl+A'; same 2-ctrl-a 3-settings 'Ctrl+,'
# the AppImage starts too
chmod +x dist/ci/packages/*.AppImage
APPIMAGE_EXTRACT_AND_RUN=1 ./dist/ci/packages/*.AppImage /tmp/prova.oc > "$out/appimage.txt" 2>&1 & pid=$!
waitwin || bad=1
sleep 4; shot 5-appimage; pkill -f /tmp/appimage_extracted || kill $pid
exit $bad
