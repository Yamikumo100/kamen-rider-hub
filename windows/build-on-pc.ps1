# Runs ON the Windows PC (windows/build-on-pc.sh sends it there with the source).
# Builds KamenRiderHub.exe with the logo as its icon, installs it in
# %LOCALAPPDATA%\Programs\KamenRiderHub with Start menu / desktop shortcuts, and opens it.
param([string]$Zip = "$HOME\Downloads\krhub-src.zip", [switch]$NoOpen)
$ErrorActionPreference = 'Stop'
$root = "$env:LOCALAPPDATA\KamenRiderHub-build"
$py = "$root\venv\Scripts\python.exe"
if (-not (Test-Path $py)) {                               # first time: Python 3.12 + the two build tools
  & py install 3.12 | Out-Null
  & py -V:3.12 -m venv "$root\venv"
  & $py -m pip install -q --disable-pip-version-check "pywebview>=5.0" pyinstaller
}
$src = "$root\src"
Remove-Item $src -Recurse -Force -ErrorAction SilentlyContinue
Expand-Archive $Zip $src
Remove-Item $Zip
Push-Location $src
$icon = @(); if (Test-Path "$src\ui\icon.ico") { $icon = @('--icon', "$src\ui\icon.ico") }   # (full paths: PyInstaller reads them from its work folder)
& $py -m PyInstaller --noconfirm --log-level WARN --windowed --name KamenRiderHub @icon `
  --add-data "$src\ui;ui" --hidden-import youtube_feed --hidden-import hub_core `
  --distpath "$root\dist" --workpath "$root\work" --specpath "$root\work" "$src\mediahub_windows.py"
if ($LASTEXITCODE -ne 0) { throw "PyInstaller failed" }
Pop-Location
if (Test-Path "$src\ui\icon.ico") {                       # (also the shortcuts' icon)
  New-Item -ItemType Directory -Force "$env:APPDATA\KamenRiderHub\artwork" | Out-Null
  Copy-Item "$src\ui\icon.ico" "$env:APPDATA\KamenRiderHub\artwork\icon.ico" -Force
}

# ---- install: close the app and its WebView2 helpers first (they keep files in use)
$dest = "$env:LOCALAPPDATA\Programs\KamenRiderHub"
Get-Process KamenRiderHub -ErrorAction SilentlyContinue | Stop-Process -Force
Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'" | Where-Object { $_.CommandLine -like '*KamenRiderHub*' } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep 3
Unregister-ScheduledTask KRHubOpen -Confirm:$false -ErrorAction SilentlyContinue
for ($i = 0; $i -lt 5 -and (Test-Path $dest); $i++) { Remove-Item $dest -Recurse -Force -ErrorAction SilentlyContinue; if (Test-Path $dest) { Start-Sleep 2 } }
if (Test-Path $dest) { throw "the old copy is still in use: $dest" }
New-Item -ItemType Directory -Force (Split-Path $dest) | Out-Null
Move-Item "$root\dist\KamenRiderHub" $dest
$exe = "$dest\KamenRiderHub.exe"
$sh = New-Object -ComObject WScript.Shell
foreach ($lnk in @("$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Kamen Rider Hub.lnk", "$([Environment]::GetFolderPath('Desktop'))\Kamen Rider Hub.lnk")) {
  $s = $sh.CreateShortcut($lnk); $s.TargetPath = $exe; $s.WorkingDirectory = $dest; $s.IconLocation = "$exe,0"; $s.Save()
}
ie4uinit.exe -show
"installed: $exe"

if (-not $NoOpen) {                                       # open it on the screen (works from an SSH session too)
  $a = New-ScheduledTaskAction -Execute $exe -WorkingDirectory $dest
  $p = New-ScheduledTaskPrincipal -UserId (whoami) -LogonType Interactive
  Register-ScheduledTask -TaskName KRHubOpen -Action $a -Principal $p -Force | Out-Null
  Start-ScheduledTask KRHubOpen
  Start-Sleep 12
  Get-Content "$env:APPDATA\KamenRiderHub\kamenriderhub.log"
}
