#!/usr/bin/env bash
# Opens a document in the installed .deb, sends real keys, takes pictures, closes the window: the app must end.
set -u
out=dist/ci/trial; mkdir -p "$out"
sudo apt-get install -y ./dist/ci/packages/*.deb >/dev/null || exit 1
xdg-mime query filetype docs/refactoring/U2-zone.oc
openbox & sleep 1
cp docs/refactoring/U2-zone.oc /tmp/prova.oc
segmento /tmp/prova.oc > "$out/app.txt" 2>&1 & pid=$!
sleep 12; import -window root "$out/1-open.png"
w=$(xdotool search --onlyvisible --name prova | tail -1); [ -n "$w" ] || w=$(xdotool search --onlyvisible --class segmento | tail -1)
xdotool windowactivate --sync "$w"; xdotool mousemove 700 780 click 1; sleep 1
xdotool key ctrl+a; sleep 1; import -window root "$out/2-ctrl-a.png"
xdotool key ctrl+comma; sleep 1; import -window root "$out/3-settings.png"
xdotool key Escape; sleep 1; xdotool key --window "$w" alt+F4; sleep 4; import -window root "$out/4-close.png"
if kill -0 $pid 2>/dev/null; then echo "the app is still running after closing its window"; kill $pid; exit 1; fi
# the AppImage starts too
chmod +x dist/ci/packages/*.AppImage
APPIMAGE_EXTRACT_AND_RUN=1 ./dist/ci/packages/*.AppImage /tmp/prova.oc > "$out/appimage.txt" 2>&1 & pid=$!
sleep 15; import -window root "$out/5-appimage.png"; kill -0 $pid || exit 1; kill $pid; true
