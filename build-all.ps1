# XenoWeather — 双端构建脚本
# 一次生成：Android APK + Windows 便携包 + 源码包，方便两端对照。
#
# 用法：
#   powershell -ExecutionPolicy Bypass -File build-all.ps1
#   powershell -ExecutionPolicy Bypass -File build-all.ps1 -Debuggable     # 带 WebView 调试
#   powershell -ExecutionPolicy Bypass -File build-all.ps1 -OnlyDesktop    # 只打电脑
#   powershell -ExecutionPolicy Bypass -File build-all.ps1 -OnlyAndroid    # 只打手机
#   powershell -ExecutionPolicy Bypass -File build-all.ps1 -SkipTests      # 跳过回归测试

param(
  [switch]$Debuggable,
  [switch]$OnlyDesktop,
  [switch]$OnlyAndroid,
  [switch]$SkipSource,
  [switch]$SkipTests
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$utf8 = New-Object System.Text.UTF8Encoding($false)
$noBom = New-Object System.Text.UTF8Encoding($false)
Add-Type -AssemblyName System.IO.Compression.FileSystem

$pkg = Get-Content (Join-Path $root 'package.json') -Raw
$version = ([regex]::Match($pkg, '"version"\s*:\s*"([^"]+)"')).Groups[1].Value
if (-not $version) { throw 'package.json 里读不到 version' }
Write-Output "== XenoWeather $version 双端构建 =="

# ---------------------------------------------------------------- regression
# Every build runs the same headless checks as `npm test`; a failed check stops
# the build so a broken feature never reaches an installer. Add new features to
# tools/regress.js when they are written.
if (-not $SkipTests) {
  Write-Output '== [0/3] regression =='
  $testScript = Join-Path $root 'tools\regress.ps1'
  & powershell -NoProfile -ExecutionPolicy Bypass -File $testScript | Select-Object -Last 3
  if ($LASTEXITCODE -ne 0) {
    throw 'regression tests failed; build aborted (use -SkipTests to override)'
  }
}

# ---------------------------------------------------------------- Android
if (-not $OnlyDesktop) {
  Write-Output '== [1/3] Android APK =='
  $apkArgs = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $root 'android-build\build-apk.ps1'))
  if ($Debuggable) { $apkArgs += '-Debuggable' }
  & powershell @apkArgs | Select-Object -Last 2
  $built = Join-Path $root "android-build\build\apk\XenoWeather-$version-android.apk"
  $target = Join-Path $root "dist\XenoWeather-$version-android.apk"
  if (Test-Path $built) {
    Copy-Item $built $target -Force
    Write-Output ("   -> dist\{0}  {1} MB" -f (Split-Path $target -Leaf), [math]::Round((Get-Item $target).Length / 1MB, 2))
  } else {
    Write-Warning "未找到 APK：$built"
  }
}

# ---------------------------------------------------------------- Windows
if (-not $OnlyAndroid) {
  Write-Output '== [2/3] Windows x64 =='
  $builder = 'C:\Users\gebilaowang66662\node_modules\.bin\electron-builder.cmd'
  if (-not (Test-Path $builder)) { throw "找不到 electron-builder：$builder" }
  $asar = Join-Path $root 'dist\win-unpacked\resources\app.asar'
  $packaged = $false
  for ($attempt = 1; $attempt -le 3 -and -not $packaged; $attempt += 1) {
    Get-Process | Where-Object { $_.ProcessName -like 'XenoWeather*' -or $_.ProcessName -like 'electron*' } |
      ForEach-Object { try { $_.Kill() } catch {} }
    Start-Sleep -Seconds 4
    Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
    $env:NODE_OPTIONS = '--use-system-ca'
    $log = Join-Path $env:TEMP "xw-eb-$attempt.log"
    # electron-builder resolves the project from the current directory; without
    # this it looked one level up and failed with "Cannot find package.json".
    Push-Location $root
    try {
      & $builder --win --x64 --dir *> $log
    } finally {
      Pop-Location
    }
    if (-not (Test-Path $asar)) { Write-Warning "attempt ${attempt}: app.asar missing"; continue }
    $text = [Text.Encoding]::UTF8.GetString([IO.File]::ReadAllBytes($asar))
    if ($text -match [regex]::Escape($version)) { $packaged = $true }
    else { Write-Warning "attempt ${attempt}: app.asar is stale"; Get-Content $log | Select-Object -Last 3 }
  }
  if (-not $packaged) { throw "电脑端打包失败：重试 3 次后 app.asar 仍不是 $version" }
  Write-Output "   (asar 校验通过：$version)"

  # Portable extras: data lives next to the exe and the folder carries an
  # uninstaller that prints its progress in the console window.
  $outDir = Join-Path $root 'dist/win-unpacked'
  $portableDir = Join-Path $root 'portable'
  $gbk = [Text.Encoding]::GetEncoding(936)
  $uninstallText = [IO.File]::ReadAllText((Join-Path $portableDir '卸载.cmd'), [Text.Encoding]::UTF8)
  $readmeText = [IO.File]::ReadAllText((Join-Path $portableDir 'README.txt'), [Text.Encoding]::UTF8)
  $utf8NoBom = New-Object System.Text.UTF8Encoding($false)
  # cmd.exe needs CRLF; the template is edited with LF line endings.
  $uninstallText = ($uninstallText -replace "`r`n", "`n") -replace "`n", "`r`n"
  $readmeText = ($readmeText -replace "`r`n", "`n") -replace "`n", "`r`n"
  [IO.File]::WriteAllText((Join-Path $outDir '卸载.cmd'), $uninstallText, $gbk)
  [IO.File]::WriteAllText((Join-Path $outDir 'uninstall.cmd'), $uninstallText, $gbk)
  [IO.File]::WriteAllText((Join-Path $outDir 'README.txt'), $readmeText, $gbk)
  # A plain copy keeps the UTF-8 original available to editors.
  [IO.File]::WriteAllText((Join-Path $outDir 'README.utf8.txt'), $readmeText, $utf8NoBom)

  $zip = Join-Path $root "dist\XenoWeather-$version-win-x64.zip"
  Remove-Item $zip -Force -ErrorAction SilentlyContinue
  [System.IO.Compression.ZipFile]::CreateFromDirectory(
    (Join-Path $root 'dist\win-unpacked'), $zip,
    [System.IO.Compression.CompressionLevel]::Optimal, $false)
  Write-Output ("   -> dist\{0}  {1} MB" -f (Split-Path $zip -Leaf), [math]::Round((Get-Item $zip).Length / 1MB, 2))
}

# ---------------------------------------------------------------- Source
if (-not $SkipSource -and -not $OnlyAndroid) {
  Write-Output '== [3/3] 源码包 =='
  $stage = Join-Path $env:TEMP 'xw-src-stage'
  if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
  New-Item -ItemType Directory $stage | Out-Null
  foreach ($item in @('index.html', 'README.md', 'README.zh-CN.md', 'CHANGELOG.md', 'package.json', 'package-lock.json', '.gitignore', 'build-all.ps1')) {
    $src = Join-Path $root $item
    if (Test-Path $src) { Copy-Item $src (Join-Path $stage $item) -Force }
  }
  foreach ($dir in @('css', 'js', 'electron', 'assets', 'screenshots', 'android-build')) {
    $srcDir = Join-Path $root $dir
    if (-not (Test-Path $srcDir)) { continue }
    $dst = Join-Path $stage $dir
    New-Item -ItemType Directory $dst -Force | Out-Null
    Get-ChildItem $srcDir -Recurse -File |
      Where-Object {
        $_.FullName -notmatch '\\android-build\\(build|assets)\\' -and
        $_.Name -notmatch '\.(keystore|jks)$'
      } |
      ForEach-Object {
        $rel = $_.FullName.Substring($srcDir.Length + 1)
        $target = Join-Path $dst $rel
        $td = Split-Path $target -Parent
        if (-not (Test-Path $td)) { New-Item -ItemType Directory $td -Force | Out-Null }
        Copy-Item $_.FullName $target -Force
      }
  }
  $srcZip = Join-Path $root "dist\XenoWeather-$version-source.zip"
  Remove-Item $srcZip -Force -ErrorAction SilentlyContinue
  [System.IO.Compression.ZipFile]::CreateFromDirectory(
    $stage, $srcZip, [System.IO.Compression.CompressionLevel]::Optimal, $false)
  Write-Output ("   -> {0}  {1} MB  ({2} files)" -f $srcZip, [math]::Round((Get-Item $srcZip).Length / 1MB, 1), (Get-ChildItem $stage -Recurse -File).Count)
}

Write-Output ''
Write-Output '== 完成 =='
Get-ChildItem (Join-Path $root 'dist') -File -Filter "*$version*" |
  Sort-Object Name |
  ForEach-Object { "   {0,-40} {1,7} MB" -f $_.Name, [math]::Round($_.Length / 1MB, 2) }
