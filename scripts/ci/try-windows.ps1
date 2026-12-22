# Installs the package, opens a document in it, sends real keys, takes pictures, closes the window: the app must end.
$ErrorActionPreference = 'Stop'
$out = 'dist/ci/trial'; New-Item -ItemType Directory -Force $out | Out-Null
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Shot($name) {
  $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  [System.Drawing.Graphics]::FromImage($bmp).CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
  $bmp.Save("$pwd/$out/$name.png")
}
$setup = (Get-ChildItem dist/ci/packages/*-setup.exe)[0].FullName
Start-Process $setup -ArgumentList '/S' -Wait
$exe = "$env:LOCALAPPDATA\Segmento\segmento.exe"
if (!(Test-Path $exe)) { throw "not installed in $exe" }
Copy-Item docs/refactoring/U2-zone.oc "$env:TEMP\prova.oc"
Start-Process "$env:TEMP\prova.oc"   # through the file association
Start-Sleep 15; Shot '1-open'
$p = Get-Process segmento
if (!$p) { throw 'the document did not open the app' }
$sh = New-Object -ComObject WScript.Shell
$sh.AppActivate($p.Id) | Out-Null; Start-Sleep 1
[System.Windows.Forms.SendKeys]::SendWait('^a'); Start-Sleep 1; Shot '2-ctrl-a-before-click'
# a click on the empty sheet, then the same keys
Add-Type -Namespace W -Name M -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y); [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, int e);'
[W.M]::SetCursorPos(500, 620) | Out-Null; [W.M]::mouse_event(2, 0, 0, 0, 0); [W.M]::mouse_event(4, 0, 0, 0, 0); Start-Sleep 1
[System.Windows.Forms.SendKeys]::SendWait('^a'); Start-Sleep 1; Shot '2-ctrl-a'
[System.Windows.Forms.SendKeys]::SendWait('^,'); Start-Sleep 1; Shot '3-settings'
[System.Windows.Forms.SendKeys]::SendWait('{ESC}'); Start-Sleep 1
$p.CloseMainWindow() | Out-Null; Start-Sleep 4; Shot '4-close'
if (Get-Process segmento -ErrorAction SilentlyContinue) { throw 'the app is still running after closing its window' }
foreach ($t in @(@('1-open', '2-ctrl-a-before-click', 'Ctrl+A'), @('2-ctrl-a', '3-settings', 'Ctrl+,'))) {
  if ((Get-FileHash "$out/$($t[0]).png").Hash -eq (Get-FileHash "$out/$($t[1]).png").Hash) { throw "$($t[2]) changed nothing on the screen" }
}
