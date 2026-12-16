@echo off
chcp 65001 >nul
setlocal

set "TARGET_DIR=%CD%"
if "%TARGET_DIR:~-1%"=="\" set "TARGET_DIR=%TARGET_DIR:~0,-1%"
set "SELF_PATH=%~f0"

echo ========================================================
echo  Radobar - Portable Build Backup (.zip)
echo  Working folder: %TARGET_DIR%
echo ========================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command "$parts = (Get-Content -Path $env:SELF_PATH -Raw -Encoding UTF8) -split ('###' + 'POWERSHELL_START###'); Invoke-Expression ($parts | Select-Object -Index 1)"

if errorlevel 1 (
    echo.
    pause
    exit /b 1
)

echo.
timeout /t 3 /nobreak >nul
exit /b 0

###POWERSHELL_START###
$ErrorActionPreference = 'Stop'
$targetDir = $env:TARGET_DIR

function Invoke-RobocopySafe {
    param(
        [string]$Source,
        [string]$Destination,
        [string[]]$ExtraArgs = @()
    )
    $argsList = @($Source, $Destination, '/E', '/XJ', '/NFL', '/NDL', '/NJH', '/NJS', '/NC', '/NS', '/NP') + $ExtraArgs
    & robocopy @argsList | Out-Null
    $rc = $LASTEXITCODE
    if ($rc -ge 8) {
        $reason = switch ($rc) {
            8  { 'Some files or directories could not be copied (locked or access denied).' }
            16 { 'Serious error: invalid path, insufficient permissions, or out of disk space.' }
            default { 'Robocopy reported critical failure code ' + $rc + '.' }
        }
        throw ('Robocopy failed for "' + $Source + '" -> "' + $Destination + '" (code ' + $rc + '): ' + $reason)
    }
}

$backupDir = $null

try {
    Write-Host '[1/6] Checking running foobar2000 instances...'
    $running = @(Get-Process -Name 'foobar2000' -ErrorAction SilentlyContinue)
    if ($running.Count -gt 0) {
        Write-Host ('      Closing foobar2000 (processes: ' + $running.Count + ')...')
        foreach ($p in $running) {
            try {
                if ($p.Path) {
                    Start-Process -FilePath $p.Path -ArgumentList '/exit' -NoNewWindow
                }
            } catch {}
        }
        for ($i = 0; $i -lt 10; $i++) {
            Start-Sleep -Seconds 1
            $running = @(Get-Process -Name 'foobar2000' -ErrorAction SilentlyContinue)
            if ($running.Count -eq 0) { break }
        }
        if ($running.Count -gt 0) {
            Write-Host '      Force terminating remaining processes...' -ForegroundColor Yellow
            $running | Stop-Process -Force -ErrorAction SilentlyContinue
            Start-Sleep -Seconds 1
        }
        $stillRunning = @(Get-Process -Name 'foobar2000' -ErrorAction SilentlyContinue)
        if ($stillRunning.Count -gt 0) {
            throw 'Unable to close running foobar2000.exe process(es). Close foobar2000 manually so database files are not locked.'
        }
    }

    Write-Host '[2/6] Preparing backup staging folder...'
    $stamp = Get-Date -Format 'yyyyMMdd_HHmmss'
    $backupRoot = Join-Path $targetDir 'Backup'
    $baseName = 'radobar_backup_' + $stamp
    $backupDir = Join-Path $backupRoot $baseName
    $zipPath = Join-Path $backupRoot ($baseName + '.zip')
    if (Test-Path $backupDir) { Remove-Item -Path $backupDir -Recurse -Force -ErrorAction SilentlyContinue }
    if (Test-Path $zipPath) { Remove-Item -Path $zipPath -Force -ErrorAction SilentlyContinue }
    New-Item -ItemType Directory -Path $backupDir -Force | Out-Null

    Write-Host '[3/6] Copying Data folder (excluding Data\Music and junctions)...'
    $srcData = Join-Path $targetDir 'Data'
    if (Test-Path $srcData) {
        $dstData = Join-Path $backupDir 'Data'
        $exclMusic = Join-Path $srcData 'Music'
        Invoke-RobocopySafe -Source $srcData -Destination $dstData -ExtraArgs @('/XD', $exclMusic)
    } else {
        Write-Host '      Data folder not found - skipped.' -ForegroundColor Yellow
    }

    $srcProfile = Join-Path $targetDir 'profile'
    if (Test-Path $srcProfile) {
        $dstProfile = Join-Path $backupDir 'profile'
        New-Item -ItemType Directory -Path $dstProfile -Force | Out-Null

        Write-Host '[4/6] Copying .js files from profile\foo_js_panel...'
        $srcJsDir = Join-Path $srcProfile 'foo_js_panel'
        if (Test-Path $srcJsDir) {
            $dstJsDir = Join-Path $dstProfile 'foo_js_panel'
            New-Item -ItemType Directory -Path $dstJsDir -Force | Out-Null
            Get-ChildItem -Path $srcJsDir -Filter '*.js' -File | ForEach-Object {
                Copy-Item -Path $_.FullName -Destination $dstJsDir -Force
            }
        } else {
            Write-Host '      Folder profile\foo_js_panel not found - skipped.' -ForegroundColor Yellow
        }

        Write-Host '[5/6] Copying profile\playlists-v2.0 and profile\user-components-x64...'
        foreach ($sub in @('playlists-v2.0', 'user-components-x64')) {
            $srcSub = Join-Path $srcProfile $sub
            if (Test-Path $srcSub) {
                $dstSub = Join-Path $dstProfile $sub
                Invoke-RobocopySafe -Source $srcSub -Destination $dstSub
            } else {
                Write-Host ('      Folder profile\' + $sub + ' not found - skipped.') -ForegroundColor Yellow
            }
        }

        Write-Host '[6/6] Copying config files and compressing to .zip...'
        foreach ($fileName in @('config.sqlite', 'metadb.sqlite', 'radio.sqlite', 'theme.fth')) {
            $srcFile = Join-Path $srcProfile $fileName
            if (Test-Path $srcFile) {
                Copy-Item -Path $srcFile -Destination $dstProfile -Force
            } else {
                Write-Host ('      File profile\' + $fileName + ' not found - skipped.') -ForegroundColor Yellow
            }
        }
    } else {
        Write-Host '[4/6] Skipped (profile folder not found).' -ForegroundColor Yellow
        Write-Host '[5/6] Skipped (profile folder not found).' -ForegroundColor Yellow
        Write-Host '[6/6] Compressing collected files to .zip...'
    }

    Get-ChildItem -Path $targetDir -Filter '*.bat' -File | ForEach-Object {
        Copy-Item -Path $_.FullName -Destination $backupDir -Force
    }

    $portMarker = Join-Path $targetDir 'portable_mode_enabled'
    if (Test-Path $portMarker) {
        Copy-Item -Path $portMarker -Destination $backupDir -Force
    }

    $stagedFiles = @(Get-ChildItem -Path $backupDir -Recurse -File -ErrorAction SilentlyContinue)
    if ($stagedFiles.Count -eq 0) {
        throw ('Nothing to back up in "' + $targetDir + '". Make sure you run this script from the Radobar root folder containing Data/ and profile/.')
    }

    Compress-Archive -Path (Join-Path $backupDir '*') -DestinationPath $zipPath -CompressionLevel Optimal -Force
    if (-not (Test-Path $zipPath)) {
        throw ('Archive was not created at "' + $zipPath + '".')
    }

    $zipSizeMb = [string]::Format([System.Globalization.CultureInfo]::InvariantCulture, '{0:0.0} MB', ((Get-Item $zipPath).Length / 1MB))
    Write-Host ''
    Write-Host ('[DONE] Backup created: ' + $zipPath) -ForegroundColor Green
    Write-Host ('       (' + $zipSizeMb + ', files: ' + $stagedFiles.Count + ')') -ForegroundColor Green
} catch {
    Write-Host ''
    Write-Host ('[ERROR] ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
} finally {
    if ($backupDir -and (Test-Path $backupDir)) {
        Remove-Item -Path $backupDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}

pause