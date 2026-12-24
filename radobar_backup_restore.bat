@echo off
chcp 65001 >nul
setlocal

set "TARGET_DIR=%CD%"
if "%TARGET_DIR:~-1%"=="\" set "TARGET_DIR=%TARGET_DIR:~0,-1%"
set "SELF_PATH=%~f0"
set "ARG1=%~1"
set "ARG2=%~2"
set "ARG3=%~3"

echo ========================================================
echo  Radobar - Portable Build Backup ^& Restore (.zip)
echo  Working folder: %TARGET_DIR%
echo ========================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command "$parts = (Get-Content -Path $env:SELF_PATH -Raw -Encoding UTF8) -split ('###' + 'POWERSHELL_START###'); Invoke-Expression ($parts | Select-Object -Index 1)"

if errorlevel 1 (
    echo.
    pause
    exit /b 1
)

exit /b 0

###POWERSHELL_START###
$ErrorActionPreference = 'Stop'
$targetDir = $env:TARGET_DIR
$arg1 = [string]$env:ARG1
$arg2 = [string]$env:ARG2
$arg3 = [string]$env:ARG3

function Sanitize-BackupBaseName([string]$rawName) {
    $clean = [string]$rawName
    $clean = $clean -replace '\.zip$', ''
    $clean = $clean -replace '[\\/:*?"<>|]+', '_'
    $clean = $clean.Trim().Trim('.')
    if (-not $clean) {
        $clean = 'radobar_backup_' + (Get-Date -Format 'yyyyMMdd_HHmmss')
    }
    return $clean
}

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

function Stop-FoobarInstances {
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
}

function Start-FoobarIfPresent {
    $fbExe = Join-Path $targetDir 'foobar2000.exe'
    if (Test-Path $fbExe) {
        Write-Host '      Launching foobar2000.exe...' -ForegroundColor Cyan
        Start-Process -FilePath $fbExe -WorkingDirectory $targetDir
    }
}

function Run-BackupMode {
    param(
        [string]$CustomName,
        [bool]$AutoMode
    )
    $backupDir = $null
    try {
        $defaultBase = 'radobar_backup_' + (Get-Date -Format 'yyyyMMdd_HHmmss')
        $chosenBase = $defaultBase
        if ($CustomName) {
            $chosenBase = Sanitize-BackupBaseName $CustomName
        } elseif (-not $AutoMode) {
            $entered = Read-Host ('Backup name (Enter for "' + $defaultBase + '")')
            Write-Host ''
            if ($entered -and $entered.Trim()) {
                $chosenBase = Sanitize-BackupBaseName $entered
            }
        }

        Stop-FoobarInstances

        Write-Host '[2/6] Preparing backup staging folder...'
        $backupRoot = Join-Path $targetDir 'Backup'
        $baseName = $chosenBase
        $backupDir = Join-Path $backupRoot ('_tmp_' + $baseName + '_' + [guid]::NewGuid().ToString('N').Substring(0, 6))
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
            foreach ($fileName in @('config.sqlite', 'metadb.sqlite', 'radio.sqlite', 'theme.fth', 'config.fb2k-dsp')) {
                $srcFile = Join-Path $srcProfile $fileName
                if (Test-Path $srcFile) {
                    Copy-Item -Path $srcFile -Destination $dstProfile -Force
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

        if ($AutoMode) {
            Start-FoobarIfPresent
            Start-Sleep -Seconds 2
        } else {
            Write-Host ''
            pause
        }
    } finally {
        if ($backupDir -and (Test-Path $backupDir)) {
            Remove-Item -Path $backupDir -Recurse -Force -ErrorAction SilentlyContinue
        }
    }
}

function Run-RestoreMode {
    param(
        [string]$ZipArg,
        [bool]$AutoMode
    )
    $backupRoot = Join-Path $targetDir 'Backup'
    if (-not (Test-Path $backupRoot)) {
        throw ('Backup folder not found: "' + $backupRoot + '".')
    }

    $archives = @(Get-ChildItem -Path $backupRoot -Filter '*.zip' -File | Sort-Object LastWriteTime -Descending)
    if ($archives.Count -eq 0) {
        throw ('No .zip backup archives found in "' + $backupRoot + '".')
    }

    $selectedZip = $null
    if ($ZipArg) {
        $candPath = if ([System.IO.Path]::IsPathRooted($ZipArg)) { $ZipArg } else { Join-Path $backupRoot $ZipArg }
        if (Test-Path $candPath) {
            $selectedZip = Get-Item $candPath
        } else {
            throw ('Backup archive not found: "' + $candPath + '".')
        }
    } else {
        Write-Host 'Available backups:' -ForegroundColor Cyan
        Write-Host ''
        for ($i = 0; $i -lt $archives.Count; $i++) {
            $f = $archives[$i]
$szMb = [string]::Format([System.Globalization.CultureInfo]::InvariantCulture, '{0:0.0} MB', ($f.Length / 1MB))
$dtStr = $f.LastWriteTime.ToString('yyyy-MM-dd HH:mm')
Write-Host ('  [' + ($i + 1) + '] ' + $f.Name + '  (' + $dtStr + ', ' + $szMb + ')')
}
Write-Host ''
$pick = Read-Host ('Enter backup number (1-' + $archives.Count + ') or press Enter to cancel')
if (-not $pick) {
Write-Host 'Restore cancelled.' -ForegroundColor Yellow
return
}
$num = 0
if (-not [int]::TryParse($pick, [ref]$num) -or $num -lt 1 -or $num -gt $archives.Count) {
throw 'Invalid backup number.'
}
$selectedZip = $archives[$num - 1]
Write-Host ''
$confirm = Read-Host ('Restore from "' + $selectedZip.Name + '"? Current settings will be overwritten [y/N]')
if ($confirm -ne 'y' -and $confirm -ne 'Y') {
Write-Host 'Restore cancelled.' -ForegroundColor Yellow
return
}
}
$stageDir = Join-Path $env:TEMP ('radobar_restore_' + [guid]::NewGuid().ToString('N'))
$savedMusicDir = Join-Path $env:TEMP ('radobar_music_hold_' + [guid]::NewGuid().ToString('N'))
$hasSavedMusic = $false
try {
Stop-FoobarInstances
Write-Host ('[2/6] Extracting "' + $selectedZip.Name + '"...')
New-Item -ItemType Directory -Path $stageDir -Force | Out-Null
Expand-Archive -Path $selectedZip.FullName -DestinationPath $stageDir -Force
Write-Host '[3/6] Preserving Data\Music folder/junction...'
$curData = Join-Path $targetDir 'Data'
$curMusic = Join-Path $curData 'Music'
if (Test-Path $curMusic) {
New-Item -ItemType Directory -Path $savedMusicDir -Force | Out-Null
Move-Item -Path $curMusic -Destination (Join-Path $savedMusicDir 'Music') -Force
$hasSavedMusic = $true
}
Write-Host '[4/6] Restoring Data folder...'
$stgData = Join-Path $stageDir 'Data'
if (Test-Path $stgData) {
if (Test-Path $curData) {
Remove-Item -Path $curData -Recurse -Force
}
New-Item -ItemType Directory -Path $curData -Force | Out-Null
Invoke-RobocopySafe -Source $stgData -Destination $curData
}
if ($hasSavedMusic) {
$restoredMusic = Join-Path $curData 'Music'
if (Test-Path $restoredMusic) {
Remove-Item -Path $restoredMusic -Recurse -Force -ErrorAction SilentlyContinue
}
Move-Item -Path (Join-Path $savedMusicDir 'Music') -Destination $restoredMusic -Force
$hasSavedMusic = $false
}
Write-Host '[5/6] Restoring profile configuration and scripts...'
$stgProfile = Join-Path $stageDir 'profile'
$curProfile = Join-Path $targetDir 'profile'
if (Test-Path $stgProfile) {
if (-not (Test-Path $curProfile)) {
New-Item -ItemType Directory -Path $curProfile -Force | Out-Null
}
$stgJs = Join-Path $stgProfile 'foo_js_panel'
if (Test-Path $stgJs) {
$curJs = Join-Path $curProfile 'foo_js_panel'
if (Test-Path $curJs) { Remove-Item -Path $curJs -Recurse -Force }
Invoke-RobocopySafe -Source $stgJs -Destination $curJs
}
foreach ($sub in @('playlists-v2.0', 'user-components-x64')) {
$stgSub = Join-Path $stgProfile $sub
if (Test-Path $stgSub) {
$curSub = Join-Path $curProfile $sub
if (Test-Path $curSub) { Remove-Item -Path $curSub -Recurse -Force }
Invoke-RobocopySafe -Source $stgSub -Destination $curSub
}
}
foreach ($fileName in @('config.sqlite', 'metadb.sqlite', 'radio.sqlite', 'theme.fth', 'config.fb2k-dsp')) {
$stgFile = Join-Path $stgProfile $fileName
if (Test-Path $stgFile) {
Copy-Item -Path $stgFile -Destination $curProfile -Force
}
}
}
Write-Host '[6/6] Restoring root files...'
$stgPort = Join-Path $stageDir 'portable_mode_enabled'
if (Test-Path $stgPort) {
Copy-Item -Path $stgPort -Destination $targetDir -Force
}
Write-Host ''
Write-Host ('[DONE] Restored from: ' + $selectedZip.Name) -ForegroundColor Green
if ($AutoMode) {
Start-FoobarIfPresent
Start-Sleep -Seconds 2
} else {
Start-FoobarIfPresent
Write-Host ''
pause
}
} finally {
if ($hasSavedMusic -and (Test-Path (Join-Path $savedMusicDir 'Music'))) {
try {
$curData = Join-Path $targetDir 'Data'
if (-not (Test-Path $curData)) { New-Item -ItemType Directory -Path $curData -Force | Out-Null }
Move-Item -Path (Join-Path $savedMusicDir 'Music') -Destination (Join-Path $curData 'Music') -Force
} catch {}
}
if (Test-Path $savedMusicDir) { Remove-Item -Path $savedMusicDir -Recurse -Force -ErrorAction SilentlyContinue }
if (Test-Path $stageDir) { Remove-Item -Path $stageDir -Recurse -Force -ErrorAction SilentlyContinue }
}
}
try {
$cmd = $arg1.ToLowerInvariant()
if ($cmd -eq 'backup') {
$isAuto = ($arg3.ToLowerInvariant() -eq 'auto' -or $arg2.ToLowerInvariant() -eq 'auto')
$bkpName = if ($arg2.ToLowerInvariant() -eq 'auto') { '' } else { $arg2 }
Run-BackupMode -CustomName $bkpName -AutoMode $isAuto
} elseif ($cmd -eq 'restore') {
$isAuto = ($arg3.ToLowerInvariant() -eq 'auto' -or $arg2.ToLowerInvariant() -eq 'auto')
$zipTarget = if ($arg2.ToLowerInvariant() -eq 'auto') { '' } else { $arg2 }
Run-RestoreMode -ZipArg $zipTarget -AutoMode $isAuto
} else {
$backupRoot = Join-Path $targetDir 'Backup'
$existingZips = if (Test-Path $backupRoot) { @(Get-ChildItem -Path $backupRoot -Filter '*.zip' -File) } else { @() }
Write-Host 'Select action:' -ForegroundColor Cyan
Write-Host '  [1] Create new backup (default)'
if ($existingZips.Count -gt 0) {
Write-Host ('  [2] Restore from backup (' + $existingZips.Count + ' available)')
} else {
Write-Host '  [2] Restore from backup (no backups yet)' -ForegroundColor DarkGray
}
Write-Host '  [0] Exit'
Write-Host ''
$choice = Read-Host 'Your choice [1/2/0]'
Write-Host ''
if ($choice -eq '0') {
Write-Host 'Cancelled.' -ForegroundColor Yellow
} elseif ($choice -eq '2') {
Run-RestoreMode -ZipArg '' -AutoMode $false
} elseif ($choice -eq '' -or $choice -eq '1') {
Run-BackupMode -CustomName '' -AutoMode $false
} else {
throw ('Invalid choice: "' + $choice + '".')
}
}
} catch {
Write-Host ''
Write-Host ('[ERROR] ' + $_.Exception.Message) -ForegroundColor Red
exit 1
}