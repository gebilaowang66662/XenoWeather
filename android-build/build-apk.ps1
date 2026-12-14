# XenoWeather Android build script (no Gradle required).
# Usage:
#   powershell -ExecutionPolicy Bypass -File android-build\build-apk.ps1
#   powershell -ExecutionPolicy Bypass -File android-build\build-apk.ps1 -SdkPath "D:\AndroidSDK"

param(
  [string]$SdkPath = 'E:\(F)GE REN XIB XI\code\AndroidSDK',
  [string]$KeystorePass = 'xenoweather',
  [string]$VersionName = '1.10.235',
  [int]$VersionCode = 289,
  [int]$TargetSdk = 36,
  [switch]$Debuggable
)

$ErrorActionPreference = 'Continue'
$ab = Split-Path -Parent $MyInvocation.MyCommand.Path
$proj = Split-Path -Parent $ab
$bt = Join-Path $SdkPath 'build-tools\36.0.0'
$androidJar = Join-Path $SdkPath 'platforms\android-35\android.jar'
$build = Join-Path $ab 'build'
$apkDir = Join-Path $build 'apk'

foreach ($tool in @('aapt2.exe', 'd8.bat', 'zipalign.exe', 'apksigner.bat')) {
  if (-not (Test-Path (Join-Path $bt $tool))) { throw "Missing build tool: $tool in $bt" }
}
if (-not (Test-Path $androidJar)) { throw "Missing android.jar: $androidJar" }

Write-Output '== sync web assets =='
$assetsDst = Join-Path $ab 'assets'
if (Test-Path $assetsDst) { Remove-Item -Recurse -Force $assetsDst }
New-Item -ItemType Directory -Path $assetsDst -Force | Out-Null
Copy-Item (Join-Path $proj 'index.html') (Join-Path $assetsDst 'index.html')
Copy-Item (Join-Path $proj 'css') (Join-Path $assetsDst 'css') -Recurse
Copy-Item (Join-Path $proj 'js') (Join-Path $assetsDst 'js') -Recurse
New-Item -ItemType Directory -Path (Join-Path $assetsDst 'assets') -Force | Out-Null
Copy-Item (Join-Path $proj 'assets\favicon.svg') (Join-Path $assetsDst 'assets\favicon.svg')
  Copy-Item (Join-Path $proj 'assets\sponsor') (Join-Path $assetsDst 'assets\sponsor') -Recurse
  Copy-Item (Join-Path $proj 'assets\photos') (Join-Path $assetsDst 'assets\photos') -Recurse
  if (Test-Path (Join-Path $proj 'assets\models3d')) {
    Copy-Item (Join-Path $proj 'assets\models3d') (Join-Path $assetsDst 'assets\models3d') -Recurse
  }
  if (Test-Path (Join-Path $proj 'assets\audio')) {
    Copy-Item (Join-Path $proj 'assets\audio') (Join-Path $assetsDst 'assets\audio') -Recurse
  }
  if (Test-Path (Join-Path $proj 'assets\space')) {
    Copy-Item (Join-Path $proj 'assets\space') (Join-Path $assetsDst 'assets\space') -Recurse
  }
  if (Test-Path (Join-Path $proj 'assets\presets')) {
  if (Test-Path (Join-Path $proj 'assets\stars')) {
  Copy-Item (Join-Path $proj 'assets\stars') (Join-Path $assetsDst 'assets\stars') -Recurse
}
Copy-Item (Join-Path $proj 'assets\presets') (Join-Path $assetsDst 'assets\presets') -Recurse
}

Write-Output '== clean =='
foreach ($d in @('res', 'apk', 'gen', 'classes', 'dex')) {
  $p = Join-Path $build $d
  if (Test-Path $p) { Remove-Item -Recurse -Force $p }
  New-Item -ItemType Directory -Path $p -Force | Out-Null
}

Write-Output '== aapt2 compile/link =='
& (Join-Path $bt 'aapt2.exe') compile --dir (Join-Path $ab 'res') -o (Join-Path $build 'res\resources.zip')
if ($LASTEXITCODE -ne 0) { throw 'aapt2 compile failed' }
$manifestPath = if ($Debuggable) { Join-Path $ab 'AndroidManifest.debug.xml' } else { Join-Path $ab 'AndroidManifest.xml' }
& (Join-Path $bt 'aapt2.exe') link -o (Join-Path $apkDir 'base.apk') -I $androidJar --manifest $manifestPath -R (Join-Path $build 'res\resources.zip') --java (Join-Path $build 'gen') --min-sdk-version 24 --target-sdk-version $TargetSdk --version-code $VersionCode --version-name $VersionName --auto-add-overlay
if ($LASTEXITCODE -ne 0) { throw 'aapt2 link failed' }

Write-Output '== javac =='
$javaFiles = @()
$javaFiles += Get-ChildItem -Recurse -Filter '*.java' (Join-Path $build 'gen') | ForEach-Object { $_.FullName }
$javaFiles += Get-ChildItem -Recurse -Filter '*.java' (Join-Path $ab 'src') | ForEach-Object { $_.FullName }
& javac -encoding UTF-8 -source 8 -target 8 -Xlint:-options -bootclasspath $androidJar -d (Join-Path $build 'classes') $javaFiles 2>&1 | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'javac failed' }

Write-Output '== d8 =='
$classFiles = Get-ChildItem -Recurse -Filter '*.class' (Join-Path $build 'classes') | ForEach-Object { $_.FullName }
& (Join-Path $bt 'd8.bat') --lib $androidJar --min-api 24 --output (Join-Path $build 'dex') $classFiles
if ($LASTEXITCODE -ne 0) { throw 'd8 failed' }

Write-Output '== package assets + classes.dex =='
# aapt2 on Windows writes asset entry names with backslashes, which Android
# cannot resolve (file:///android_asset/css/styles.css). 7-Zip writes proper
# forward slashes, so assets and the dex are added with 7z instead.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$sevenZip = $null
foreach ($name in @('7z.exe', '7za.exe')) {
  $cmd = Get-Command $name -ErrorAction SilentlyContinue
  if ($cmd) { $sevenZip = $cmd.Source; break }
}
if (-not $sevenZip) {
  $candidates = @(
    (Join-Path $env:ProgramFiles '7-Zip\7z.exe'),
    (Join-Path ${env:ProgramFiles(x86)} '7-Zip\7z.exe')
  )
  $cache = Join-Path $env:LOCALAPPDATA 'electron-builder\Cache'
  if (Test-Path $cache) {
    $candidates += Get-ChildItem $cache -Recurse -Filter '7za.exe' -ErrorAction SilentlyContinue |
      ForEach-Object { $_.FullName }
  }
  $sevenZip = $candidates | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
}
if (-not $sevenZip) { throw 'A 7-Zip executable (7z.exe/7za.exe) is required to package assets' }

$base = Join-Path $apkDir 'base.apk'
$unaligned = Join-Path $apkDir 'unaligned.apk'
if (Test-Path $unaligned) { Remove-Item -Force $unaligned }
Copy-Item $base $unaligned -Force

Push-Location $ab
& $sevenZip a -tzip -y $unaligned 'assets' | Out-Null
if ($LASTEXITCODE -ne 0) { Pop-Location; throw '7z add assets failed' }
Pop-Location

Push-Location (Join-Path $build 'dex')
& $sevenZip a -tzip -y $unaligned 'classes.dex' | Out-Null
if ($LASTEXITCODE -ne 0) { Pop-Location; throw '7z add classes.dex failed' }
Pop-Location

$check = [System.IO.Compression.ZipFile]::OpenRead($unaligned)
$arsc = $check.Entries | Where-Object { $_.FullName -eq 'resources.arsc' }
$badEntry = $check.Entries | Where-Object { $_.FullName -match '\\' } | Select-Object -First 1
$check.Dispose()
if (-not $arsc) { throw 'resources.arsc missing from APK' }
if ($arsc.Length -ne $arsc.CompressedLength) { throw 'resources.arsc must be stored uncompressed for targetSdk 30+' }
if ($badEntry) { throw ('APK entry with backslash: ' + $badEntry.FullName) }

Write-Output '== zipalign =='
$aligned = Join-Path $apkDir 'aligned.apk'
if (Test-Path $aligned) { Remove-Item -Force $aligned }
& (Join-Path $bt 'zipalign.exe') -f -p 4 $unaligned $aligned
if ($LASTEXITCODE -ne 0) { throw 'zipalign failed' }

Write-Output '== sign =='
$ks = Join-Path $ab 'xenoweather.keystore'
if (-not (Test-Path $ks)) {
  & keytool -genkeypair -keystore $ks -alias xenoweather -keyalg RSA -keysize 2048 -validity 10000 -storepass $KeystorePass -keypass $KeystorePass -dname 'CN=XenoWeather, OU=XenoWeather, O=XenoWeather, L=Shanghai, ST=Shanghai, C=CN' 2>&1 | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'keytool failed' }
}
$outApk = Join-Path $apkDir ("XenoWeather-$VersionName-android.apk")
if (Test-Path $outApk) { Remove-Item -Force $outApk }
& (Join-Path $bt 'apksigner.bat') sign --ks $ks --ks-key-alias xenoweather --ks-pass "pass:$KeystorePass" --key-pass "pass:$KeystorePass" --out $outApk $aligned
if ($LASTEXITCODE -ne 0) { throw 'apksigner failed' }
& (Join-Path $bt 'apksigner.bat') verify $outApk
if ($LASTEXITCODE -ne 0) { throw 'apksigner verify failed' }

Copy-Item $outApk (Join-Path $proj "dist\XenoWeather-$VersionName-android.apk") -Force
Write-Output ('APK: ' + $outApk)
Write-Output ('Size: ' + (Get-Item $outApk).Length + ' bytes')
