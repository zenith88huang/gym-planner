$ErrorActionPreference = 'Stop'

function Invoke-BuildTool($Executable, $Arguments) {
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "Build tool failed: $(Split-Path -Leaf $Executable), exit code $LASTEXITCODE"
    }
}

Push-Location -LiteralPath $PSScriptRoot
$previousSigningPassword = $env:FORM_ATLAS_SIGNING_PASSWORD
try {
    $dev = if ($env:ANDROID_DEV) { $env:ANDROID_DEV } else { 'C:/Users/CJY/AndroidDev' }
    $jdk = if ($env:JDK_HOME) { $env:JDK_HOME } else { Join-Path $dev 'jdk-17' }
    $sdk = if ($env:SDK_HOME) { $env:SDK_HOME } else { Join-Path $dev 'sdk' }
    $keystore = if ($env:GYM_KEYSTORE) { $env:GYM_KEYSTORE } else { Join-Path $dev 'keys/gym.keystore' }
    if (!(Test-Path -LiteralPath $keystore -PathType Leaf)) {
        throw 'The existing Android signing keystore is required for an upgrade build.'
    }

    if (!$env:FORM_ATLAS_SIGNING_PASSWORD) {
        # Match the existing Bash builder's signing configuration without echoing it.
        $legacyBuild = Get-Content -LiteralPath 'build-apk.sh' -Raw
        $env:FORM_ATLAS_SIGNING_PASSWORD = [regex]::Match($legacyBuild, '--ks-pass pass:([^\s]+)').Groups[1].Value
    }
    if (!$env:FORM_ATLAS_SIGNING_PASSWORD) { throw 'The Android signing password is missing.' }

    $data = Get-Content -LiteralPath 'data.js' -Raw
    $version = [regex]::Match($data, 'APP_VERSION\s*=\s*"([0-9.]+)"').Groups[1].Value
    $versionCode = [regex]::Match($data, 'APP_VERSION_CODE\s*=\s*(\d+)').Groups[1].Value
    if (!$version -or !$versionCode) { throw 'Missing version information in data.js.' }

    $buildTools = Join-Path $sdk 'build-tools/34.0.0'
    $platform = Join-Path $sdk 'platforms/android-34/android.jar'
    $java = Join-Path $jdk 'bin/java.exe'
    $aapt2 = Join-Path $buildTools 'aapt2.exe'
    $out = 'build/form-atlas-' + [guid]::NewGuid().ToString('N')
    $assetRoot = "$out/assets"
    New-Item -ItemType Directory -Force -Path $assetRoot, "$out/gen", "$out/classes", "$out/dex", 'dist' | Out-Null
$webFiles = @('index.html', 'styles.css', 'data.js', 'store.js', 'ui.js', 'atlas.js', 'interactions.js', 'screens.js',
        'settings.js', 'settings.css', 'review.js', 'review.css', 'main.js')
    Copy-Item -LiteralPath $webFiles -Destination $assetRoot
    Copy-Item -LiteralPath 'assets' -Destination $assetRoot -Recurse
    # v5.3: all app refs now point at assets/v5.3; keep v5.2 in the repo only, not in the APK.
    $legacyV52 = Join-Path $out 'assets/assets/v5.2'
    if (Test-Path -LiteralPath $legacyV52) { Remove-Item -LiteralPath $legacyV52 -Recurse -Force }

    Invoke-BuildTool $aapt2 @('compile', '--dir', 'android/res', '-o', "$out/res.zip")
    Invoke-BuildTool $aapt2 @('link', '-o', "$out/base.apk", '-I', $platform, '--manifest', 'android/AndroidManifest.xml',
        "$out/res.zip", '--java', "$out/gen", '--min-sdk-version', '26', '--target-sdk-version', '34',
        '--version-code', $versionCode, '--version-name', $version)
    $sources = @(Get-ChildItem -LiteralPath "$out/gen", 'android/java' -Filter '*.java' -Recurse |
        ForEach-Object { Resolve-Path -Relative -LiteralPath $_.FullName })
    Invoke-BuildTool (Join-Path $jdk 'bin/javac.exe') (@('-encoding', 'UTF-8', '-source', '17', '-target', '17',
        '-classpath', $platform, '-d', "$out/classes") + $sources)
    $classes = @(Get-ChildItem -LiteralPath "$out/classes" -Filter '*.class' -Recurse |
        ForEach-Object { Resolve-Path -Relative -LiteralPath $_.FullName })
    Invoke-BuildTool $java (@('-cp', (Join-Path $buildTools 'lib/d8.jar'), 'com.android.tools.r8.D8',
        '--release', '--min-api', '26', '--lib', $platform, '--output', "$out/dex") + $classes)
    # Windows aapt2 writes backslashes in nested asset names. jar uses APK-compatible slashes.
    Invoke-BuildTool (Join-Path $jdk 'bin/jar.exe') @('uf', "$out/base.apk", '-C', "$out/dex", 'classes.dex', '-C', $out, 'assets')
    Invoke-BuildTool (Join-Path $buildTools 'zipalign.exe') @('-f', '4', "$out/base.apk", "$out/aligned.apk")

    $apk = "dist/FormAtlas-v$version.apk"
    $signer = Join-Path $buildTools 'lib/apksigner.jar'
    Invoke-BuildTool $java @('-jar', $signer, 'sign', '--ks', $keystore, '--ks-pass', 'env:FORM_ATLAS_SIGNING_PASSWORD',
        '--key-pass', 'env:FORM_ATLAS_SIGNING_PASSWORD', '--out', $apk, "$out/aligned.apk")
    Invoke-BuildTool $java @('-jar', $signer, 'verify', '--print-certs', $apk)
    Get-Item -LiteralPath $apk
} finally {
    $env:FORM_ATLAS_SIGNING_PASSWORD = $previousSigningPassword
    Pop-Location
}
