$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

$root = Split-Path -Parent $PSScriptRoot
$releasesDir = Join-Path $root 'releases'
$stagingBase = Join-Path $root '.release-staging'
$version = '1.0.0'

Write-Host "=== MuseFlow v$version Release Packager ===" -ForegroundColor Cyan

# 1. Ensure production frontend build is fresh
Push-Location $root
try {
  npm run build | Out-Host
  if ($LASTEXITCODE -ne 0) { throw 'Frontend build failed' }
} finally {
  Pop-Location
}

# Clean previous staging & releases
if (Test-Path $stagingBase) { Remove-Item $stagingBase -Recurse -Force }
New-Item -ItemType Directory -Force -Path $releasesDir, $stagingBase | Out-Null

function Write-Utf8Lf([string]$Path, [string]$Text) {
  $dir = Split-Path -Parent $Path
  if (!(Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
  $lf = $Text -replace "`r`n", "`n"
  [IO.File]::WriteAllText($Path, $lf, [Text.UTF8Encoding]::new($false))
}

function Write-Utf8CrLf([string]$Path, [string]$Text) {
  $dir = Split-Path -Parent $Path
  if (!(Test-Path $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
  $crlf = ($Text -replace "`r`n", "`n") -replace "`n", "`r`n"
  [IO.File]::WriteAllText($Path, $crlf, [Text.UTF8Encoding]::new($false))
}

# 2. Prepare clean production-only node_modules in staging
$prodBase = Join-Path $stagingBase 'prod-base'
New-Item -ItemType Directory -Force -Path $prodBase | Out-Null
Copy-Item (Join-Path $root 'package.json') (Join-Path $prodBase 'package.json')
Copy-Item (Join-Path $root 'package-lock.json') (Join-Path $prodBase 'package-lock.json')
Copy-Item (Join-Path $root '.env.example') (Join-Path $prodBase '.env.example')
Copy-Item (Join-Path $root 'dist') (Join-Path $prodBase 'dist') -Recurse
Copy-Item (Join-Path $root 'server') (Join-Path $prodBase 'server') -Recurse

Write-Host "Installing production-only dependencies into staging..."
Push-Location $prodBase
try {
  npm ci --omit=dev --ignore-scripts | Out-Host
  if ($LASTEXITCODE -ne 0) { throw 'npm ci --omit=dev failed' }
} finally {
  Pop-Location
}

$nodeExe = (Get-Command node).Source
$ffmpegExe = 'C:\ffmpeg-7.1.1-essentials_build\bin\ffmpeg.exe'
$ffprobeExe = 'C:\ffmpeg-7.1.1-essentials_build\bin\ffprobe.exe'
if (!(Test-Path $ffmpegExe)) { $ffmpegExe = (Get-Command ffmpeg -ErrorAction SilentlyContinue).Source }
if (!(Test-Path $ffprobeExe)) { $ffprobeExe = (Get-Command ffprobe -ErrorAction SilentlyContinue).Source }

function Copy-AppCore([string]$TargetDir) {
  New-Item -ItemType Directory -Force -Path $TargetDir | Out-Null
  foreach ($item in @('package.json', 'package-lock.json', '.env.example', 'dist', 'server', 'node_modules')) {
    Copy-Item (Join-Path $prodBase $item) (Join-Path $TargetDir $item) -Recurse
  }
}

function Copy-WinRuntime([string]$TargetDir) {
  $rtDir = Join-Path $TargetDir 'runtime'
  $toolsDir = Join-Path $TargetDir 'tools'
  New-Item -ItemType Directory -Force -Path $rtDir, $toolsDir | Out-Null
  Copy-Item $nodeExe (Join-Path $rtDir 'node.exe')
  if ($ffmpegExe -and (Test-Path $ffmpegExe)) { Copy-Item $ffmpegExe (Join-Path $toolsDir 'ffmpeg.exe') }
  if ($ffprobeExe -and (Test-Path $ffprobeExe)) { Copy-Item $ffprobeExe (Join-Path $toolsDir 'ffprobe.exe') }
}

$winStartBat = @'
@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "data" mkdir "data"
echo Starting MuseFlow at http://127.0.0.1:3100 ...
start "MuseFlow Server" /min cmd /c ""%~dp0runtime\node.exe" --experimental-strip-types "%~dp0server\index.ts""
timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:3100"
echo MuseFlow is running. Close the minimized "MuseFlow Server" window or run 停止MuseFlow.bat to stop.
'@

$winStopBat = @'
@echo off
chcp 65001 >nul
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*MuseFlow*server*index.ts*' -or ($_.Name -eq 'node.exe' -and $_.CommandLine -like '*server\index.ts*') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"
echo MuseFlow stopped.
'@

# ==============================================================================
# 3. Windows Portable Edition
# ==============================================================================
Write-Host "Building Windows Portable Edition..." -ForegroundColor Yellow
$winPortDir = Join-Path $stagingBase "MuseFlow-$version-win-x64-portable"
Copy-AppCore $winPortDir
Copy-WinRuntime $winPortDir
Write-Utf8CrLf (Join-Path $winPortDir '启动MuseFlow.bat') $winStartBat
Write-Utf8CrLf (Join-Path $winPortDir '停止MuseFlow.bat') $winStopBat

$winPortZip = Join-Path $releasesDir "MuseFlow-$version-win-x64-portable.zip"
if (Test-Path $winPortZip) { Remove-Item $winPortZip -Force }
tar -a -c -f $winPortZip -C $stagingBase "MuseFlow-$version-win-x64-portable"

# ==============================================================================
# 4. Windows Installer Edition
# ==============================================================================
Write-Host "Building Windows Installer Edition..." -ForegroundColor Yellow
$winInstDir = Join-Path $stagingBase "MuseFlow-$version-win-x64-installer"
$winInstPayload = Join-Path $winInstDir 'app'
Copy-AppCore $winInstPayload
Copy-WinRuntime $winInstPayload
Write-Utf8CrLf (Join-Path $winInstPayload '启动MuseFlow.bat') $winStartBat
Write-Utf8CrLf (Join-Path $winInstPayload '停止MuseFlow.bat') $winStopBat

$installPs1 = @'
param(
  [string]$Destination = "$env:LOCALAPPDATA\Programs\MuseFlow",
  [switch]$Silent
)
$ErrorActionPreference = 'Stop'
$src = Join-Path $PSScriptRoot 'app'
if (!(Test-Path $src)) { throw "安装包缺少 app 目录，请完整解压后重试。" }

if (!$Silent) {
  $inputPath = Read-Host "请输入 MuseFlow 安装目录 (直接回车默认: $Destination)"
  if ($inputPath.Trim()) { $Destination = $inputPath.Trim() }
}

$Destination = [IO.Path]::GetFullPath($Destination)
Write-Host "正在安装 MuseFlow 到 $Destination ..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path $Destination | Out-Null
$robolog = robocopy $src $Destination /E /COPY:DAT /R:2 /W:1 /NFL /NDL /NJH /NJS
if ($LASTEXITCODE -ge 8) { throw "复制文件失败 (robocopy exit $LASTEXITCODE)" }

# Create Desktop & Start Menu shortcuts
$wsh = New-Object -ComObject WScript.Shell
$desktop = [Environment]::GetFolderPath('Desktop')
$startMenu = Join-Path ([Environment]::GetFolderPath('Programs')) 'MuseFlow'
New-Item -ItemType Directory -Force -Path $startMenu | Out-Null

foreach ($lnkPath in @((Join-Path $desktop 'MuseFlow.lnk'), (Join-Path $startMenu 'MuseFlow.lnk'))) {
  $sc = $wsh.CreateShortcut($lnkPath)
  $sc.TargetPath = Join-Path $Destination '启动MuseFlow.bat'
  $sc.WorkingDirectory = $Destination
  $sc.Description = 'MuseFlow 无限画布 AI 创作工作台'
  $sc.Save()
}

$uninstallPs1 = @"
param([switch]`$KeepData)
`$ErrorActionPreference = 'Stop'
& (Join-Path `$PSScriptRoot '停止MuseFlow.bat')
Remove-Item (Join-Path ([Environment]::GetFolderPath('Desktop')) 'MuseFlow.lnk') -Force -ErrorAction SilentlyContinue
Remove-Item (Join-Path ([Environment]::GetFolderPath('Programs')) 'MuseFlow') -Recurse -Force -ErrorAction SilentlyContinue
if (`$KeepData) {
  Get-ChildItem `$PSScriptRoot -Exclude 'data' | Remove-Item -Recurse -Force -ErrorAction SilentlyContinue
} else {
  Remove-Item `$PSScriptRoot -Recurse -Force -ErrorAction SilentlyContinue
}
Write-Host 'MuseFlow 已卸载。'
"@
[IO.File]::WriteAllText((Join-Path $Destination 'Uninstall.ps1'), $uninstallPs1, [Text.UTF8Encoding]::new($false))

Write-Host "安装完成！桌面和开始菜单已创建 MuseFlow 快捷方式。" -ForegroundColor Green
if (!$Silent) {
  Start-Process (Join-Path $Destination '启动MuseFlow.bat')
}
'@

$setupBat = @'
@echo off
chcp 65001 >nul
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Install.ps1"
pause
'@

Write-Utf8CrLf (Join-Path $winInstDir 'Install.ps1') $installPs1
Write-Utf8CrLf (Join-Path $winInstDir 'MuseFlow-Setup.bat') $setupBat

$winInstZip = Join-Path $releasesDir "MuseFlow-$version-win-x64-installer.zip"
if (Test-Path $winInstZip) { Remove-Item $winInstZip -Force }
tar -a -c -f $winInstZip -C $stagingBase "MuseFlow-$version-win-x64-installer"

# ==============================================================================
# 5. macOS Portable Edition
# ==============================================================================
Write-Host "Building macOS Portable Edition..." -ForegroundColor Yellow
$macPortDir = Join-Path $stagingBase "MuseFlow-$version-mac-portable"
Copy-AppCore $macPortDir

$macStartCmd = @'
#!/bin/bash
set -e
DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$DIR"
mkdir -p "$DIR/data"

if ! command -v node >/dev/null 2>&1; then
  echo "未检测到 Node.js，请先安装 Node.js 22+ (推荐: brew install node 或访问 https://nodejs.org)"
  read -p "按回车退出..."
  exit 1
fi

if ! command -v ffmpeg >/dev/null 2>&1; then
  echo "提示: 未检测到 ffmpeg，视频合成/尾帧提取功能将不可用 (可通过 brew install ffmpeg 安装)。"
fi

if [ -f "$DIR/.museflow.pid" ]; then
  OLD_PID=$(cat "$DIR/.museflow.pid" 2>/dev/null || true)
  if [ -n "$OLD_PID" ] && kill -0 "$OLD_PID" 2>/dev/null; then
    open "http://127.0.0.1:3100"
    exit 0
  fi
fi

nohup node --experimental-strip-types "$DIR/server/index.ts" > "$DIR/data/museflow.log" 2>&1 &
echo $! > "$DIR/.museflow.pid"
sleep 2
open "http://127.0.0.1:3100"
echo "MuseFlow 已启动: http://127.0.0.1:3100"
'@

$macStopCmd = @'
#!/bin/bash
DIR="$(cd "$(dirname "$0")" && pwd)"
if [ -f "$DIR/.museflow.pid" ]; then
  PID=$(cat "$DIR/.museflow.pid" 2>/dev/null || true)
  if [ -n "$PID" ]; then
    kill "$PID" 2>/dev/null || true
  fi
  rm -f "$DIR/.museflow.pid"
fi
pkill -f "MuseFlow.*server/index.ts" 2>/dev/null || true
echo "MuseFlow 已停止。"
'@

$macReadme = @'
MuseFlow macOS 免安装版使用说明
==============================
1. 运行前提：macOS 需安装 Node.js 22+ 与 FFmpeg（可通过 Homebrew 安装：brew install node ffmpeg）。
2. 解压后双击「启动MuseFlow.command」即可在默认浏览器打开 http://127.0.0.1:3100。
3. 若首次双击提示“无法验证开发者”或权限不足，请在终端执行：
   chmod +x 启动MuseFlow.command 停止MuseFlow.command
   xattr -dr com.apple.quarantine .
'@

Write-Utf8Lf (Join-Path $macPortDir '启动MuseFlow.command') $macStartCmd
Write-Utf8Lf (Join-Path $macPortDir '停止MuseFlow.command') $macStopCmd
Write-Utf8Lf (Join-Path $macPortDir 'README-macOS.txt') $macReadme

$macPortZip = Join-Path $releasesDir "MuseFlow-$version-mac-portable.zip"
if (Test-Path $macPortZip) { Remove-Item $macPortZip -Force }
tar -a -c -f $macPortZip -C $stagingBase "MuseFlow-$version-mac-portable"

# ==============================================================================
# 6. macOS Installer Edition (with MuseFlow.app bundle)
# ==============================================================================
Write-Host "Building macOS Installer Edition..." -ForegroundColor Yellow
$macInstDir = Join-Path $stagingBase "MuseFlow-$version-mac-installer"
$macAppDir = Join-Path $macInstDir 'MuseFlow.app'
$macContents = Join-Path $macAppDir 'Contents'
$macMacOS = Join-Path $macContents 'MacOS'
$macResources = Join-Path $macContents 'Resources'
$macAppCore = Join-Path $macResources 'app'
New-Item -ItemType Directory -Force -Path $macMacOS, $macResources | Out-Null

Copy-AppCore $macAppCore
Write-Utf8Lf (Join-Path $macAppCore '启动MuseFlow.command') $macStartCmd
Write-Utf8Lf (Join-Path $macAppCore '停止MuseFlow.command') $macStopCmd

$infoPlist = @"
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>MuseFlow</string>
  <key>CFBundleDisplayName</key>
  <string>MuseFlow</string>
  <key>CFBundleIdentifier</key>
  <string>com.museflow.desktop</string>
  <key>CFBundleVersion</key>
  <string>$version</string>
  <key>CFBundleShortVersionString</key>
  <string>$version</string>
  <key>CFBundleExecutable</key>
  <string>MuseFlow</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>LSMinimumSystemVersion</key>
  <string>12.0</string>
</dict>
</plist>
"@
Write-Utf8Lf (Join-Path $macContents 'Info.plist') $infoPlist

$macAppLauncher = @'
#!/bin/bash
RESOURCES_DIR="$(cd "$(dirname "$0")/../Resources/app" && pwd)"
exec /bin/bash "$RESOURCES_DIR/启动MuseFlow.command"
'@
Write-Utf8Lf (Join-Path $macMacOS 'MuseFlow') $macAppLauncher

$macInstallCmd = @'
#!/bin/bash
set -e
SRC_DIR="$(cd "$(dirname "$0")" && pwd)"
DEST_APP="$HOME/Applications/MuseFlow.app"

mkdir -p "$HOME/Applications"
rm -rf "$DEST_APP"
cp -R "$SRC_DIR/MuseFlow.app" "$DEST_APP"
chmod +x "$DEST_APP/Contents/MacOS/MuseFlow"
chmod +x "$DEST_APP/Contents/Resources/app/启动MuseFlow.command"
chmod +x "$DEST_APP/Contents/Resources/app/停止MuseFlow.command"
xattr -dr com.apple.quarantine "$DEST_APP" 2>/dev/null || true

echo "MuseFlow.app 已安装到 $DEST_APP"
open "$DEST_APP"
'@

$macUninstallCmd = @'
#!/bin/bash
pkill -f "MuseFlow.app/Contents/Resources/app/server/index.ts" 2>/dev/null || true
rm -rf "$HOME/Applications/MuseFlow.app"
echo "MuseFlow.app 已从 ~/Applications 卸载。"
'@

Write-Utf8Lf (Join-Path $macInstDir '双击安装.command') $macInstallCmd
Write-Utf8Lf (Join-Path $macInstDir '卸载MuseFlow.command') $macUninstallCmd
Write-Utf8Lf (Join-Path $macInstDir 'README-macOS.txt') $macReadme

$macInstZip = Join-Path $releasesDir "MuseFlow-$version-mac-installer.zip"
if (Test-Path $macInstZip) { Remove-Item $macInstZip -Force }
tar -a -c -f $macInstZip -C $stagingBase "MuseFlow-$version-mac-installer"

# Clean staging
Remove-Item $stagingBase -Recurse -Force

Write-Host "`n=== All 4 Release Packages Built ===" -ForegroundColor Green
Get-ChildItem $releasesDir | Select-Object Name, @{N='SizeMB';E={[math]::Round($_.Length/1MB,2)}}
