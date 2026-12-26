@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion

set "TARGET_DIR=%CD%"
if "%TARGET_DIR:~-1%"=="\" set "TARGET_DIR=%TARGET_DIR:~0,-1%"
set "SELF_PATH=%~f0"
set "AUTO_ARG=%~1"
set "DRY_OUT_ARG=%~2"
set "SELF_UPDATED_FLAG=%~3"

powershell -NoProfile -ExecutionPolicy Bypass -Command "$parts = (Get-Content -Path $env:SELF_PATH -Raw -Encoding UTF8) -split ('###' + 'POWERSHELL_START###'); Invoke-Expression ($parts | Select-Object -Index 1)" & if errorlevel 99 (cmd /c ""%SELF_PATH%" "%AUTO_ARG%" "%DRY_OUT_ARG%" --self-updated" & exit /b !errorlevel!) else if errorlevel 1 (echo. & pause & exit /b 1) else (exit /b 0)

###POWERSHELL_START###
$ErrorActionPreference = 'Stop'

$sw = [System.Diagnostics.Stopwatch]::new()
$script:totalBytes = 0L

function Read-HostTimed([string]$prompt) {
    $wasRunning = $sw.IsRunning
    if ($wasRunning) { $sw.Stop() }
    try {
        return (Read-Host $prompt)
    } finally {
        if ($wasRunning) { $sw.Start() }
    }
}

$dryMode = ($env:AUTO_ARG -match '^(/|-)?dry$')
$targetDir = $env:TARGET_DIR
$radobarCfgFile = Join-Path $targetDir 'Data\json\radobar.json'
$legacyRadobarCfgFile = Join-Path $targetDir 'Data\radobar.json'
$activeCfgProbe = if (Test-Path $radobarCfgFile) { $radobarCfgFile } elseif (Test-Path $legacyRadobarCfgFile) { $legacyRadobarCfgFile } else { '' }
$inetAllowFile = Join-Path $targetDir 'Data\internet_allow.txt'
$isOfflineMode = $false
if ($activeCfgProbe) {
    try {
        $rbCfg = (Get-Content -Path $activeCfgProbe -Raw -Encoding UTF8 | ConvertFrom-Json)
        if ($null -ne $rbCfg.internet_allow -and (-not [bool]$rbCfg.internet_allow)) {
            $isOfflineMode = $true
        }
    } catch {}
} elseif (Test-Path $inetAllowFile) {
    $inetFlag = (Get-Content -Path $inetAllowFile -Raw -ErrorAction SilentlyContinue).Trim().ToLowerInvariant()
    if ($inetFlag -in @('0', 'false', 'no', 'off')) {
        $isOfflineMode = $true
    }
}
if ($isOfflineMode) {
    if ($dryMode) {
        $dryOut = Join-Path $env:TEMP 'radobar_dry_check.json'
        $dryTmp = $dryOut + '.tmp'
        $dryJson = (@{ error = 'offline'; hasUpdates = $false } | ConvertTo-Json)
        Set-Content -Path $dryTmp -Value $dryJson -Encoding UTF8
        Move-Item -Path $dryTmp -Destination $dryOut -Force
        exit 0
    }
    Write-Host 'Offline mode is active (internet access disabled in Radobar settings). Update aborted.' -ForegroundColor Yellow
    Write-Host ''
    pause
    exit 0
}
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType](3072 -bor 12288)
if ((-not $dryMode) -and ($env:SELF_UPDATED_FLAG -ne '--self-updated')) {
    try {
        $ghHost = 'github' + '.com'
        $selfBatUrl = 'https://' + $ghHost + '/killadog/Radobar/releases/latest/download/radobar_install_update.bat'
        $tmpSelfBat = $env:SELF_PATH + '.new'
        $wcSelf = New-Object System.Net.WebClient
        $wcSelf.Headers.Add('User-Agent', 'Radobar-Updater')
        $wcSelf.DownloadFile($selfBatUrl, $tmpSelfBat)
        $newBatRaw = Get-Content -Path $tmpSelfBat -Raw -Encoding UTF8
        if ($newBatRaw -match 'POWERSHELL_START') {
            $oldHash = (Get-FileHash -Path $env:SELF_PATH -Algorithm SHA256).Hash
            $newHash = (Get-FileHash -Path $tmpSelfBat -Algorithm SHA256).Hash
            if ($oldHash -ne $newHash) {
                Move-Item -Path $tmpSelfBat -Destination $env:SELF_PATH -Force
                Write-Host 'Installer script updated to latest release! Restarting...' -ForegroundColor Green
                Write-Host ''
                exit 99
            }
        }
        if (Test-Path $tmpSelfBat) { Remove-Item -Path $tmpSelfBat -Force -ErrorAction SilentlyContinue }
    } catch {
        if (Test-Path ($env:SELF_PATH + '.new')) { Remove-Item -Path ($env:SELF_PATH + '.new') -Force -ErrorAction SilentlyContinue }
    }
}

if (-not $dryMode) {
    Write-Host '========================================================'
    Write-Host ' Radobar - Portable foobar2000 (x64) Installer & Updater '
    Write-Host (' Target folder: ' + $targetDir)
    Write-Host '========================================================'
    Write-Host ''
}

$isExistingInstall = (Test-Path (Join-Path $targetDir 'foobar2000.exe')) -or (Test-Path (Join-Path $targetDir 'Data\js\common.js')) -or (Test-Path (Join-Path $targetDir 'Data\common.js')) -or (Test-Path $radobarCfgFile) -or (Test-Path $legacyRadobarCfgFile) -or (Test-Path (Join-Path $targetDir 'Data\radobar_version.txt')) -or (Test-Path (Join-Path $targetDir 'portable_mode_enabled'))
if (-not $isExistingInstall) {
    $selfName = [System.IO.Path]::GetFileName($env:SELF_PATH)
    $foreignItems = @(Get-ChildItem -Path $targetDir -Force -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne $selfName })
    if ($foreignItems.Count -gt 0) {
        Write-Host ('ALARM! Current folder (' + $targetDir + ') is not empty! (' + $foreignItems.Count + ' item(s) found)') -ForegroundColor Red
        Write-Host 'Installing Radobar into a non-empty folder (e.g. Downloads or Desktop) may mix files.' -ForegroundColor Yellow
        $ansDirty = Read-HostTimed 'Continue anyway? (y/N, default N)'
        if ($ansDirty.Trim() -notmatch '^(y|yes|д|да)$') {
            Write-Host 'Installation aborted by user.' -ForegroundColor Yellow
            exit 0
        }
        Write-Host ''
    }
}

$autoMode = $true
if ($dryMode -or ($env:AUTO_ARG -match '^(/|-)?auto$')) {
    $autoMode = $true
} else {
    $ansAuto = Read-HostTimed 'Auto-confirm component downloads/updates without prompts? (Y/n, default Y)'
    if ($ansAuto.Trim() -match '^(n|no|н|нет)$') {
        $autoMode = $false
        Write-Host 'Interactive mode enabled: you will be prompted before each download.' -ForegroundColor Yellow
    }
    Write-Host ''
}

$sw.Start()

function Format-Bytes([long]$bytes) {
    if ($bytes -le 0) { return '0 MB' }
    if ($bytes -lt 1MB) {
        return ([string]::Format([System.Globalization.CultureInfo]::InvariantCulture, '{0:0.0} KB', ($bytes / 1KB)))
    }
    return ([string]::Format([System.Globalization.CultureInfo]::InvariantCulture, '{0:0.0} MB', ($bytes / 1MB)))
}

function Download-File {
    param(
        [string]$Uri,
        [string]$OutFile,
        [hashtable]$ReqHeaders,
        [object]$WebSession = $null
    )
    $req = [System.Net.HttpWebRequest]::Create($Uri)
    $req.AllowAutoRedirect = $true
    $req.Timeout = 30000
    $req.ReadWriteTimeout = 30000
    if ($WebSession -and $WebSession.Cookies) {
        $req.CookieContainer = $WebSession.Cookies
    }
    if ($ReqHeaders) {
        foreach ($k in $ReqHeaders.Keys) {
            $kl = $k.ToLowerInvariant()
            if ($kl -eq 'user-agent') { $req.UserAgent = $ReqHeaders[$k] }
            elseif ($kl -eq 'referer') { $req.Referer = $ReqHeaders[$k] }
            elseif ($kl -eq 'accept') { $req.Accept = $ReqHeaders[$k] }
            else { $req.Headers.Add($k, $ReqHeaders[$k]) }
        }
    }

    $resp = $null
    $inStream = $null
    $outStream = $null
    $chFill = [char]9608
    $chEmpty = [char]9617
    $barLen = 20

    try {
        $resp = $req.GetResponse()
        $totalLen = $resp.ContentLength
        $inStream = $resp.GetResponseStream()
        $outStream = [System.IO.File]::Create($OutFile)

        $buf = New-Object byte[] 65536
        $downloaded = 0L
        $lastTick = [Environment]::TickCount - 200
        $lastLine = ''

        while (($read = $inStream.Read($buf, 0, $buf.Length)) -gt 0) {
            $outStream.Write($buf, 0, $read)
            $downloaded += $read
            $now = [Environment]::TickCount
            if (($now - $lastTick) -ge 80 -or ($totalLen -gt 0 -and $downloaded -ge $totalLen)) {
                $lastTick = $now
                if ($totalLen -gt 0) {
                    $ratio = [Math]::Min(1.0, [Math]::Max(0.0, ($downloaded / [double]$totalLen)))
                    $pct = [int][Math]::Floor($ratio * 100.0)
                    $filled = [int][Math]::Round($ratio * $barLen)
                    $bar = ([string]::new($chFill, $filled)) + ([string]::new($chEmpty, ($barLen - $filled)))
                    $line = ('      Downloading ' + [char]91 + $bar + [char]93 + ' ' + $pct + '% (' + (Format-Bytes $downloaded) + ' / ' + (Format-Bytes $totalLen) + ')').PadRight(68)
                } else {
                    $line = ('      Downloading ' + (Format-Bytes $downloaded) + '...').PadRight(68)
                }
                if ($line -ne $lastLine) {
                    $lastLine = $line
                    Write-Host ("`r" + $line) -NoNewline -ForegroundColor DarkCyan
                }
            }
        }
        Write-Host ("`r" + (' ' * 70) + "`r") -NoNewline
    } finally {
        if ($outStream) { $outStream.Dispose() }
        if ($inStream) { $inStream.Dispose() }
        if ($resp) { $resp.Close() }
    }

    if (Test-Path $OutFile) {
        $script:totalBytes += (Get-Item $OutFile).Length
    }
}

function Confirm-Step([string]$promptText) {
    if ($autoMode) { return $true }
    $ans = Read-HostTimed ('      ' + $promptText + ' (Y/n, default Y)')
    return ($ans.Trim() -notmatch '^(n|no|н|нет)$')
}

[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType](3072 -bor 12288)

$radobarRepo = 'killadog/Radobar'
$jsPanelRepo = 'santiagorod92/foo_js_panel'

$ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
$headers = @{ 'User-Agent' = $ua }
$ghHeaders = @{ 'User-Agent' = $ua; 'Accept' = 'application/vnd.github+json' }
$proto = 'https:' + '//'

$targetDir = $env:TARGET_DIR
$fbExe = Join-Path $targetDir 'foobar2000.exe'
$profileDir = Join-Path $targetDir 'profile'
$compDestDir = Join-Path $profileDir 'user-components-x64\foo_js_panel'
$compDll = Join-Path $compDestDir 'foo_js_panel.dll'
$rbVerFile = Join-Path $targetDir 'Data\radobar_version.txt'
$legacyEqFile = Join-Path $targetDir 'Data\eq_state.json'
$isAlreadyInstalled = Test-Path $fbExe

function Parse-SemVer([string]$raw) {
    if (-not $raw) { return $null }
    $m = [regex]::Match($raw, '(\d+\.\d+(?:\.\d+)?(?:\.\d+)?)')
    if ($m.Success) {
        try { return [version]$m.Groups[1].Value } catch { return $null }
    }
    return $null
}

function Get-LocalJsPanelVersion([string]$dllPath) {
    if (-not (Test-Path $dllPath)) { return $null }

    try {
        $vi = (Get-Item $dllPath).VersionInfo
        foreach ($cand in @($vi.ProductVersion, $vi.FileVersion)) {
            $v = Parse-SemVer $cand
            if ($v -and $v.Major -ge 1 -and $v.ToString() -ne '1.0.0.0') { return $v }
        }
    } catch {}

    try {
        $dllBytes = [System.IO.File]::ReadAllBytes($dllPath)
        $dllLatin = [System.Text.Encoding]::GetEncoding(28591).GetString($dllBytes)
        $dllUni = [System.Text.Encoding]::Unicode.GetString($dllBytes)

        foreach ($blob in @($dllLatin, $dllUni)) {
            $mCtx = [regex]::Match($blob, '(?:foo_js_panel|JS Panel)[\x00-\x20:v-]{0,40}(\d+\.\d+\.\d+)', 'IgnoreCase')
            if ($mCtx.Success) {
                $vCtx = Parse-SemVer $mCtx.Groups[1].Value
                if ($vCtx -and $vCtx.Major -ge 1) { return $vCtx }
            }
        }

        $candidates = @()
        foreach ($blob in @($dllLatin, $dllUni)) {
            $mDllAll = [regex]::Matches($blob, '(?:^|\x00)v?(1\.\d+\.\d+)(?:\x00|$)')
            foreach ($m in $mDllAll) {
                $vItem = Parse-SemVer $m.Groups[1].Value
                if ($vItem) { $candidates += $vItem }
            }
        }
        if ($candidates.Count -gt 0) {
            return ($candidates | Sort-Object -Descending | Select-Object -First 1)
        }
    } catch {}

    return $null
}

if ($dryMode) {
    $dryOut = if ($env:DRY_OUT_ARG) { $env:DRY_OUT_ARG } else { (Join-Path $env:TEMP 'radobar_dry_check.json') }
    $dryTmp = $dryOut + '.tmp'
    try {
        $localFbVer = $null
        if (Test-Path $fbExe) {
            $localFbVer = Parse-SemVer (Get-Item $fbExe).VersionInfo.ProductVersion
        }
        $winBase = [Uri]($proto + 'www.foobar2000.org/windows')
        $winResp = Invoke-WebRequest -Uri $winBase -Headers $headers -UseBasicParsing
        $winHtml = $winResp.Content
        $allAnchors = [regex]::Matches($winHtml, '<a\b[^>]*?href\s*=\s*["'']?([^"''\s>]+)["'']?[^>]*>([\s\S]*?)</a>', 'IgnoreCase')
        $href64 = $null
        foreach ($a in $allAnchors) {
            $inner = ($a.Groups[2].Value -replace '<[^>]+>', '').Trim()
            if ($inner -eq '64-bit') { $href64 = $a.Groups[1].Value; break }
        }
        if (-not $href64) {
            foreach ($a in $allAnchors) {
                if ($a.Groups[1].Value -match 'x64') { $href64 = $a.Groups[1].Value; break }
            }
        }
        $remoteFbVer = Parse-SemVer $href64
        if (-not $remoteFbVer) {
            $mPageVer = [regex]::Match($winHtml, 'Latest stable version[\s\S]{0,120}?(\d+\.\d+(?:\.\d+)?)', 'IgnoreCase')
            if ($mPageVer.Success) { $remoteFbVer = Parse-SemVer $mPageVer.Groups[1].Value }
        }
        $fbNeedUpd = [bool]((-not (Test-Path $fbExe)) -or (-not $localFbVer) -or ($remoteFbVer -and ($localFbVer -lt $remoteFbVer)))

        $localJsVer = Get-LocalJsPanelVersion -dllPath $compDll
        $jsApiUrl = $proto + 'api.' + 'github' + '.com/repos/' + $jsPanelRepo + '/releases/latest'
        $jsRel = Invoke-RestMethod -Uri $jsApiUrl -Headers $ghHeaders
        $remoteJsVer = Parse-SemVer $jsRel.tag_name
        $jsNeedUpd = [bool]((-not (Test-Path $compDll)) -or (-not $localJsVer) -or ($remoteJsVer -and ($localJsVer -lt $remoteJsVer)))

        $localRbTag = ''
        foreach ($cfgCand in @($radobarCfgFile, $legacyRadobarCfgFile)) {
            if (-not $localRbTag -and (Test-Path $cfgCand)) {
                try {
                    $rbCfgVer = (Get-Content -Path $cfgCand -Raw -Encoding UTF8 | ConvertFrom-Json)
                    if ($rbCfgVer.version) { $localRbTag = ([string]$rbCfgVer.version).Trim() }
                } catch {}
            }
        }
        if (-not $localRbTag -and (Test-Path $rbVerFile)) {
            $localRbTag = (Get-Content -Path $rbVerFile -Raw -ErrorAction SilentlyContinue).Trim()
        }
        $rbApiUrl = $proto + 'api.' + 'github' + '.com/repos/' + $radobarRepo + '/releases/latest'
        $rbRel = Invoke-RestMethod -Uri $rbApiUrl -Headers $ghHeaders
        $remoteRbTag = ($rbRel.tag_name).Trim()
        $localRbVer = Parse-SemVer $localRbTag
        $remoteRbVer = Parse-SemVer $remoteRbTag
        $rbUpToDate = $false
        $hasCommonJs = (Test-Path (Join-Path $targetDir 'Data\js\common.js')) -or (Test-Path (Join-Path $targetDir 'Data\common.js'))
        if ($localRbTag -and $hasCommonJs) {
            if ($localRbVer -and $remoteRbVer) { $rbUpToDate = ($localRbVer -ge $remoteRbVer) }
            else { $rbUpToDate = ($localRbTag -eq $remoteRbTag) }
        }
        $rbNeedUpd = (-not $rbUpToDate)

        $fbChgUrl = $proto + 'www.foobar2000.org/changelog'
        $jsChgUrl = if ($jsRel.html_url) { [string]$jsRel.html_url } else { ($proto + 'github' + '.com/' + $jsPanelRepo + '/releases/latest') }
        $rbChgUrl = if ($rbRel.html_url) { [string]$rbRel.html_url } else { ($proto + 'github' + '.com/' + $radobarRepo + '/releases/latest') }

        $resObj = [ordered]@{
            error = ''
            hasUpdates = [bool]($fbNeedUpd -or $jsNeedUpd -or $rbNeedUpd)
            fbCurrent = if ($localFbVer) { 'v' + $localFbVer } else { '-' }
            fbRemote = if ($remoteFbVer) { 'v' + $remoteFbVer } else { '-' }
            fbUpdate = $fbNeedUpd
            fbUrl = $fbChgUrl
            jsCurrent = if ($localJsVer) { 'v' + $localJsVer } else { '-' }
            jsRemote = if ($remoteJsVer) { 'v' + $remoteJsVer } else { ([string]$jsRel.tag_name).Trim() }
            jsUpdate = $jsNeedUpd
            jsUrl = $jsChgUrl
            rbCurrent = if ($localRbTag) { $localRbTag } else { '-' }
            rbRemote = if ($remoteRbTag) { $remoteRbTag } else { '-' }
            rbUpdate = $rbNeedUpd
            rbUrl = $rbChgUrl
        }
        Set-Content -Path $dryTmp -Value ($resObj | ConvertTo-Json -Compress) -Encoding UTF8
        Move-Item -Path $dryTmp -Destination $dryOut -Force
    } catch {
        Write-Host ('[DRY ERROR] ' + $_.Exception.Message) -ForegroundColor Red
        $errObj = [ordered]@{ error = [string]$_.Exception.Message; hasUpdates = $false }
        Set-Content -Path $dryTmp -Value ($errObj | ConvertTo-Json -Compress) -Encoding UTF8
        Move-Item -Path $dryTmp -Destination $dryOut -Force
        pause
    }
    exit 0
}

function Find-RadobarSourceRoot([string]$extractRoot) {
    $candidates = @($extractRoot)
    $subDirs = @(Get-ChildItem -Path $extractRoot -Directory -Recurse -ErrorAction SilentlyContinue)
    foreach ($d in $subDirs) {
        $candidates += $d.FullName
    }
    foreach ($cand in $candidates) {
        $hasData = Test-Path (Join-Path $cand 'Data')
        $hasProfile = Test-Path (Join-Path $cand 'profile')
        if ($hasData -and $hasProfile) {
            return $cand
        }
    }
    $fallbackData = $subDirs | Where-Object { $_.Name -eq 'Data' } | Select-Object -First 1
    if ($fallbackData) {
        return $fallbackData.Parent.FullName
    }
    return $null
}

$tmpDir = Join-Path $env:TEMP ('radobar_setup_' + [guid]::NewGuid().ToString('N'))
$script:7zFull = $null

function Ensure-7Zip {
    if ($script:7zFull -and (Test-Path $script:7zFull)) { return $script:7zFull }
    if (-not (Test-Path $tmpDir)) { New-Item -ItemType Directory -Path $tmpDir -Force | Out-Null }

    Write-Host '      Preparing 7-Zip extractor in temp folder...'
    $7zrUrl = $proto + 'www.7-zip.org/a/7zr.exe'
    $7zr = Join-Path $tmpDir '7zr.exe'
    Download-File -Uri $7zrUrl -OutFile $7zr -ReqHeaders $headers

    $7zPageUrl = $proto + 'www.7-zip.org/download.html'
    $7zBase = [Uri]$7zPageUrl
    $7zHtml = (Invoke-WebRequest -Uri $7zBase -Headers $headers -UseBasicParsing).Content
    $m7zExe = [regex]::Match($7zHtml, 'href\s*=\s*["'']?([^"''\s>]*?/7z\d+\.exe)', 'IgnoreCase')
    if (-not $m7zExe.Success) { throw 'Failed to find 7-Zip download link' }

    $7zPkgUrl = [Uri]::new($7zBase, $m7zExe.Groups[1].Value)
    $7zPkg = Join-Path $tmpDir '7z_pkg.exe'
    Download-File -Uri $7zPkgUrl -OutFile $7zPkg -ReqHeaders $headers

    $7zFullDir = Join-Path $tmpDir '7zfull'
    Start-Process -FilePath $7zr -ArgumentList ('x "' + $7zPkg + '" -o"' + $7zFullDir + '" 7z.exe 7z.dll -bso0 -bsp0 -y') -Wait -NoNewWindow
    $7zExePath = Join-Path $7zFullDir '7z.exe'
    if (-not (Test-Path $7zExePath)) { throw 'Failed to extract 7z.exe' }

    $script:7zFull = $7zExePath
    return $script:7zFull
}

$sumFb = ''
$sumJs = ''
$sumRb = ''

try {
    Write-Host '[1/5] Checking running foobar2000 instances...'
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
    }

    # --- STEP 2: FOOBAR2000 ---
    Write-Host '[2/5] Checking foobar2000 (x64)...'
    $localFbVer = $null
    if (Test-Path $fbExe) {
        $localFbVer = Parse-SemVer (Get-Item $fbExe).VersionInfo.ProductVersion
    }

    $winBase = [Uri]($proto + 'www.foobar2000.org/windows')
    $winResp = Invoke-WebRequest -Uri $winBase -Headers $headers -SessionVariable fbSess -UseBasicParsing
    $winHtml = $winResp.Content
    $allAnchors = [regex]::Matches($winHtml, '<a\b[^>]*?href\s*=\s*["'']?([^"''\s>]+)["'']?[^>]*>([\s\S]*?)</a>', 'IgnoreCase')
    $href64 = $null
    foreach ($a in $allAnchors) {
        $inner = ($a.Groups[2].Value -replace '<[^>]+>', '').Trim()
        if ($inner -eq '64-bit') { $href64 = $a.Groups[1].Value; break }
    }
    if (-not $href64) {
        foreach ($a in $allAnchors) {
            if ($a.Groups[1].Value -match 'x64') { $href64 = $a.Groups[1].Value; break }
        }
    }
    if (-not $href64) { throw 'Failed to find 64-bit download link on foobar2000.org' }

    $remoteFbVer = Parse-SemVer $href64
    if (-not $remoteFbVer) {
        $mPageVer = [regex]::Match($winHtml, 'Latest stable version[\s\S]{0,120}?(\d+\.\d+(?:\.\d+)?)', 'IgnoreCase')
        if ($mPageVer.Success) { $remoteFbVer = Parse-SemVer $mPageVer.Groups[1].Value }
    }

    if ((Test-Path $fbExe) -and $localFbVer -and $remoteFbVer -and ($localFbVer -ge $remoteFbVer)) {
        Write-Host ('      Skipped (v' + $localFbVer + ' is up to date)') -ForegroundColor DarkGray
        $sumFb = 'Skipped (v' + $localFbVer + ' is up to date)'
    } else {
        $targetFbLabel = if ($remoteFbVer) { 'v' + $remoteFbVer } else { 'latest' }
        $fbPrompt = if ($localFbVer) {
            'Download and update foobar2000 x64 (v' + $localFbVer + ' -> ' + $targetFbLabel + ')?'
        } else {
            'Download and install foobar2000 x64 (' + $targetFbLabel + ')?'
        }

        if (-not (Confirm-Step $fbPrompt)) {
            $sumFb = 'Skipped by user'
            Write-Host ('      ' + $sumFb) -ForegroundColor Yellow
        } else {
            $7z = Ensure-7Zip
            $step1Url = [Uri]::new($winBase, $href64)
            $installer = Join-Path $tmpDir 'fb2k_x64_setup.exe'
            $dlHeaders = @{ 'User-Agent' = $ua; 'Referer' = $winBase.AbsoluteUri }
            Download-File -Uri $step1Url -OutFile $installer -ReqHeaders $dlHeaders -WebSession $fbSess
            if ((Get-Item $installer).Length -lt 1000000) {
                $step2Html = Get-Content -Path $installer -Raw
                $exeMatch = [regex]::Match($step2Html, 'href\s*=\s*["'']?([^"''\s>]*\.exe)', 'IgnoreCase')
                if (-not $exeMatch.Success) { throw 'Failed to extract direct .exe link for foobar2000' }
                $exeUrl = [Uri]::new($step1Url, $exeMatch.Groups[1].Value)
                $dlHeaders['Referer'] = $step1Url.AbsoluteUri
                $script:totalBytes -= (Get-Item $installer).Length
                Download-File -Uri $exeUrl -OutFile $installer -ReqHeaders $dlHeaders -WebSession $fbSess
            }

            $7zArgsFb = 'x "' + $installer + '" -o"' + $targetDir + '" -xr!$PLUGINSDIR -xr!uninstall.exe -xr!"foobar2000 Shell Associations Updater.exe" -bso0 -bsp0 -y'
            $proc = Start-Process -FilePath $7z -ArgumentList $7zArgsFb -Wait -PassThru -NoNewWindow
            if ($proc.ExitCode -ne 0) { throw ('Failed to extract foobar2000 (code ' + $proc.ExitCode + ')') }

            foreach ($junk in @('foobar2000 Shell Associations Updater.exe', 'uninstall.exe')) {
                $junkPath = Join-Path $targetDir $junk
                if (Test-Path $junkPath) { Remove-Item -Path $junkPath -Force -ErrorAction SilentlyContinue }
            }

            $portMarker = Join-Path $targetDir 'portable_mode_enabled'
            if (-not (Test-Path $portMarker)) { New-Item -ItemType File -Path $portMarker -Force | Out-Null }

            $newFbVer = Parse-SemVer (Get-Item $fbExe).VersionInfo.ProductVersion
            $newVerStr = if ($newFbVer) { 'v' + $newFbVer } elseif ($remoteFbVer) { 'v' + $remoteFbVer } else { 'latest' }
            if ($localFbVer) {
                $sumFb = 'Updated (v' + $localFbVer + ' -> ' + $newVerStr + ')'
            } else {
                $sumFb = 'Installed (' + $newVerStr + ')'
            }
            Write-Host ('      ' + $sumFb) -ForegroundColor Green
        }
    }

    # --- STEP 3: FOO_JS_PANEL ---
    Write-Host '[3/5] Checking foo_js_panel...'
    $localJsVer = Get-LocalJsPanelVersion -dllPath $compDll

    $jsApiUrl = $proto + 'api.' + 'github' + '.com/repos/' + $jsPanelRepo + '/releases/latest'
    $jsRel = Invoke-RestMethod -Uri $jsApiUrl -Headers $ghHeaders
    $remoteJsVer = Parse-SemVer $jsRel.tag_name

    if ((Test-Path $compDll) -and $localJsVer -and $remoteJsVer -and ($localJsVer -ge $remoteJsVer)) {
        Write-Host ('      Skipped (v' + $localJsVer + ' is up to date)') -ForegroundColor DarkGray
        $sumJs = 'Skipped (v' + $localJsVer + ' is up to date)'
    } else {
        $compAsset = $jsRel.assets | Where-Object { $_.name -match '\.fb2k-component$' } | Select-Object -First 1
        if (-not $compAsset) { throw 'No .fb2k-component asset found in latest foo_js_panel release' }

        $newJsStr = if ($remoteJsVer) { 'v' + $remoteJsVer } else { $jsRel.tag_name }
        $jsPrompt = if ($localJsVer) {
            'Download and update foo_js_panel (v' + $localJsVer + ' -> ' + $newJsStr + ')?'
        } else {
            'Download and install foo_js_panel (' + $newJsStr + ')?'
        }

        if (-not (Confirm-Step $jsPrompt)) {
            $sumJs = 'Skipped by user'
            Write-Host ('      ' + $sumJs) -ForegroundColor Yellow
        } else {
            $7z = Ensure-7Zip
            $compFile = Join-Path $tmpDir $compAsset.name
            Download-File -Uri $compAsset.browser_download_url -OutFile $compFile -ReqHeaders $headers

            New-Item -ItemType Directory -Path $compDestDir -Force | Out-Null
            $7zArgsComp = 'e "' + $compFile + '" -o"' + $compDestDir + '" x64\* -bso0 -bsp0 -y'
            $pComp = Start-Process -FilePath $7z -ArgumentList $7zArgsComp -Wait -PassThru -NoNewWindow
            if ($pComp.ExitCode -ne 0) { throw ('Failed to extract foo_js_panel (code ' + $pComp.ExitCode + ')') }

            if ($localJsVer) {
                $sumJs = 'Updated (v' + $localJsVer + ' -> ' + $newJsStr + ')'
            } else {
                $sumJs = 'Installed (' + $newJsStr + ')'
            }
            Write-Host ('      ' + $sumJs) -ForegroundColor Green
        }
    }

    # --- STEP 4: RADOBAR SCRIPTS ---
    Write-Host '[4/5] Checking Radobar scripts...'
    $localRbTag = $null
    foreach ($cfgCand in @($radobarCfgFile, $legacyRadobarCfgFile)) {
        if (-not $localRbTag -and (Test-Path $cfgCand)) {
            try {
                $rbCfgVer = (Get-Content -Path $cfgCand -Raw -Encoding UTF8 | ConvertFrom-Json)
                if ($rbCfgVer.version) {
                    $localRbTag = ([string]$rbCfgVer.version).Trim()
                }
            } catch {}
        }
    }
    if (-not $localRbTag -and (Test-Path $rbVerFile)) {
        $localRbTag = (Get-Content -Path $rbVerFile -Raw -ErrorAction SilentlyContinue).Trim()
    }
    $rbApiUrl = $proto + 'api.' + 'github' + '.com/repos/' + $radobarRepo + '/releases/latest'
    $rbRel = Invoke-RestMethod -Uri $rbApiUrl -Headers $ghHeaders
    $remoteRbTag = ($rbRel.tag_name).Trim()
    $localRbVer = Parse-SemVer $localRbTag
    $remoteRbVer = Parse-SemVer $remoteRbTag
    $isRbUpToDate = $false
    $hasCommonJsNow = (Test-Path (Join-Path $targetDir 'Data\js\common.js')) -or (Test-Path (Join-Path $targetDir 'Data\common.js'))
    if ($localRbTag -and $hasCommonJsNow) {
        if ($localRbVer -and $remoteRbVer) {
            $isRbUpToDate = ($localRbVer -ge $remoteRbVer)
        } else {
            $isRbUpToDate = ($localRbTag -eq $remoteRbTag)
        }
    }
    if ($isRbUpToDate) {
        Write-Host ('      Skipped (' + $localRbTag + ' is up to date)') -ForegroundColor DarkGray
        $sumRb = 'Skipped (' + $localRbTag + ' is up to date)'
    } else {
        $rbPrompt = if ($localRbTag) {
            'Download and update Radobar scripts (' + $localRbTag + ' -> ' + $remoteRbTag + ')?'
        } else {
            'Download and install Radobar scripts (' + $remoteRbTag + ')?'
        }

        if (-not (Confirm-Step $rbPrompt)) {
            $sumRb = 'Skipped by user'
            Write-Host ('      ' + $sumRb) -ForegroundColor Yellow
        } else {
            $7z = Ensure-7Zip
            $rbZipUrl = $rbRel.zipball_url
            $rbAsset = $rbRel.assets | Where-Object { $_.name -match '\.(zip|7z)$' } | Select-Object -First 1
            if ($rbAsset) {
                $rbZipUrl = $rbAsset.browser_download_url
            }
            $rbPkg = Join-Path $tmpDir 'radobar_release.zip'
            Download-File -Uri $rbZipUrl -OutFile $rbPkg -ReqHeaders $headers
            $rbExtractDir = Join-Path $tmpDir 'radobar_unpacked'
            New-Item -ItemType Directory -Path $rbExtractDir -Force | Out-Null
            $pRb = Start-Process -FilePath $7z -ArgumentList ('x "' + $rbPkg + '" -o"' + $rbExtractDir + '" -bso0 -bsp0 -y') -Wait -PassThru -NoNewWindow
            if ($pRb.ExitCode -ne 0) { throw ('Failed to extract Radobar release (code ' + $pRb.ExitCode + ')') }

            $radobarSrcDir = Find-RadobarSourceRoot -extractRoot $rbExtractDir
            if (-not $radobarSrcDir) {
                throw 'Invalid Radobar release archive structure (Data folder not found)'
            }

            $srcData = Join-Path $radobarSrcDir 'Data'
            $dstData = Join-Path $targetDir 'Data'
            $dstDataJson = Join-Path $dstData 'json'
            New-Item -ItemType Directory -Path $dstData -Force | Out-Null
            New-Item -ItemType Directory -Path $dstDataJson -Force | Out-Null

            # Migrate legacy root JSON user files into Data\json\ if upgrading from older layout
            $userJsonNames = @('radobar.json', 'ui_theme.json', 'ui_presets.json', 'radio_traffic.json', 'radio_names.json', 'playlist_last_tracks.json', 'playlist_locks.json', 'playlist_folders.json')
            foreach ($uJson in $userJsonNames) {
                $oldRootJson = Join-Path $dstData $uJson
                $newSubJson = Join-Path $dstDataJson $uJson
                if (Test-Path $oldRootJson) {
                    if (-not (Test-Path $newSubJson)) {
                        Move-Item -Path $oldRootJson -Destination $newSubJson -Force -ErrorAction SilentlyContinue
                    } else {
                        Remove-Item -Path $oldRootJson -Force -ErrorAction SilentlyContinue
                    }
                }
            }

            # Clean up legacy root .js files moved into Data\js\
            foreach ($oldRootJs in @('common.js', 'effects_engine.js', 'i18n.js', 'pl_modals.js', 'debug_hud.js', 'stat.js')) {
                $oldJsPath = Join-Path $dstData $oldRootJs
                if (Test-Path $oldJsPath) {
                    Remove-Item -Path $oldJsPath -Force -ErrorAction SilentlyContinue
                }
            }

            $excludeDataFiles = @()
            foreach ($userFile in ($userJsonNames + @('eq_state.json', 'internet_allow.txt'))) {
                if ((Test-Path (Join-Path $dstDataJson $userFile)) -or (Test-Path (Join-Path $dstData $userFile))) {
                    $excludeDataFiles += $userFile
                }
            }
            if ($excludeDataFiles.Count -gt 0) {
                & robocopy $srcData $dstData /E /XF $excludeDataFiles /NFL /NDL /NJH /NJS /NC /NS /NP | Out-Null
            } else {
                & robocopy $srcData $dstData /E /NFL /NDL /NJH /NJS /NC /NS /NP | Out-Null
            }
            if ($LASTEXITCODE -ge 8) { throw ('Robocopy failed while copying Data (code ' + $LASTEXITCODE + ')') }

            $srcProfile = Join-Path $radobarSrcDir 'profile'
            $srcJsDir = Join-Path $srcProfile 'foo_js_panel'
            $dstJsDir = Join-Path $profileDir 'foo_js_panel'
            New-Item -ItemType Directory -Path $dstJsDir -Force | Out-Null
            if (Test-Path $srcJsDir) {
                Get-ChildItem -Path $srcJsDir -Filter '*.js' -File | ForEach-Object {
                    Copy-Item -Path $_.FullName -Destination $dstJsDir -Force
                }
            }
            foreach ($cfgFile in @('config.sqlite', 'theme.fth', 'config.fb2k-dsp')) {
                $srcCfg = Join-Path $srcProfile $cfgFile
                $dstCfg = Join-Path $profileDir $cfgFile
                if ((Test-Path $srcCfg) -and (-not (Test-Path $dstCfg))) {
                    Copy-Item -Path $srcCfg -Destination $dstCfg -Force
                }
            }
            $srcPlaylists = Join-Path $srcProfile 'playlists-v2.0'
            $dstPlaylists = Join-Path $profileDir 'playlists-v2.0'
            if ((Test-Path $srcPlaylists) -and (-not (Test-Path $dstPlaylists))) {
                Copy-Item -Path $srcPlaylists -Destination $dstPlaylists -Recurse -Force
            }
            Get-ChildItem -Path $radobarSrcDir -Filter '*.bat' -File | ForEach-Object {
                Copy-Item -Path $_.FullName -Destination $targetDir -Force
            }
            $legacyBackupBat = Join-Path $targetDir 'radobar_backup.bat'
            if (Test-Path $legacyBackupBat) {
                Remove-Item -Path $legacyBackupBat -Force -ErrorAction SilentlyContinue
            }
            $cfgObj = [ordered]@{
                version = $remoteRbTag
                internet_allow = $true
                debug_hud = $false
                hud_state = $null
                eq = $null
            }
            if (Test-Path $radobarCfgFile) {
                try {
                    $existingCfg = (Get-Content -Path $radobarCfgFile -Raw -Encoding UTF8 | ConvertFrom-Json)
                    if ($null -ne $existingCfg.internet_allow) { $cfgObj.internet_allow = [bool]$existingCfg.internet_allow }
                    if ($null -ne $existingCfg.debug_hud) { $cfgObj.debug_hud = [bool]$existingCfg.debug_hud }
                    if ($null -ne $existingCfg.hud_state) { $cfgObj.hud_state = $existingCfg.hud_state }
                    if ($null -ne $existingCfg.eq) { $cfgObj.eq = $existingCfg.eq }
                } catch {}
            }
            if (Test-Path $inetAllowFile) {
                $legacyFlag = (Get-Content -Path $inetAllowFile -Raw -ErrorAction SilentlyContinue).Trim().ToLowerInvariant()
                $cfgObj.internet_allow = -not ($legacyFlag -in @('0', 'false', 'no', 'off'))
                Remove-Item -Path $inetAllowFile -Force -ErrorAction SilentlyContinue
            }
            if (Test-Path $legacyEqFile) {
                try {
                    $cfgObj.eq = (Get-Content -Path $legacyEqFile -Raw -Encoding UTF8 | ConvertFrom-Json)
                } catch {}
                Remove-Item -Path $legacyEqFile -Force -ErrorAction SilentlyContinue
            }
            if (Test-Path $rbVerFile) {
                Remove-Item -Path $rbVerFile -Force -ErrorAction SilentlyContinue
            }
            $cfgJsonText = ($cfgObj | ConvertTo-Json -Depth 5)
            $cfgJsonText = [regex]::Replace($cfgJsonText, '"bands":\s*\[[^\]]*\]', {
                param($m)
                ($m.Value -replace '\s+', ' ' -replace '\[\s+', '[' -replace '\s+\]', ']')
            })
            Set-Content -Path $radobarCfgFile -Value $cfgJsonText -Encoding UTF8
            if ($localRbTag) {
                $sumRb = 'Updated (' + $localRbTag + ' -> ' + $remoteRbTag + ')'
            } else {
                $sumRb = 'Installed (' + $remoteRbTag + ')'
            }
            Write-Host ('      ' + $sumRb) -ForegroundColor Green
        }
    }

    # --- STEP 5: FINISH ---
    Write-Host '[5/5] Finalizing setup...'
    $sw.Stop()
    $elapsedStr = [string]::Format([System.Globalization.CultureInfo]::InvariantCulture, '{0:0.0}s', $sw.Elapsed.TotalSeconds)
    $dlStr = Format-Bytes $script:totalBytes

    Write-Host ''
    Write-Host '========================================================' -ForegroundColor Cyan
    Write-Host (' Summary (completed in ' + $elapsedStr + ', downloaded ' + $dlStr + '):') -ForegroundColor Cyan
    Write-Host (' - foobar2000   : ' + $sumFb)
    Write-Host (' - foo_js_panel : ' + $sumJs)
    Write-Host (' - Radobar      : ' + $sumRb)
    Write-Host '========================================================' -ForegroundColor Cyan
    Write-Host ''

    if (-not $isAlreadyInstalled -and (Test-Path $fbExe)) {
        $myMusic = [Environment]::GetFolderPath('MyMusic')
        if ($myMusic -and (Test-Path $myMusic)) {
            Write-Host 'Note: a junction links Data\Music to this PC folder' -ForegroundColor DarkGray
            Write-Host '      (files stay on this machine, not copied inside the portable folder).' -ForegroundColor DarkGray
            $ansLink = Read-Host ('Link Data\Music to local Music folder (' + $myMusic + ')? (Y/n, default Y)')
            if ($ansLink.Trim() -notmatch '^(n|no|н|нет)$') {
                $linkPath = Join-Path $targetDir 'Data\Music'
                if (Test-Path $linkPath) { cmd /c ('rmdir "' + $linkPath + '"') 2>$null }
                if (-not (Test-Path $linkPath)) {
                    cmd /c ('mklink /J "' + $linkPath + '" "' + $myMusic + '"') | Out-Null
                    Write-Host 'Data\Music junction created.' -ForegroundColor Green
                } else {
                    Write-Host 'Data\Music already exists and is not empty - skipped.' -ForegroundColor Yellow
                }
            }
        }
    }

    if (Test-Path $fbExe) {
        if ($autoMode) {
            Start-Process -FilePath $fbExe -WorkingDirectory $targetDir
        } else {
            $ansRun = Read-Host 'Launch foobar2000 now? (Y/n, default Y)'
            if ($ansRun.Trim() -notmatch '^(n|no|н|нет)$') {
                Start-Process -FilePath $fbExe -WorkingDirectory $targetDir
            }
        }
    }

} catch {
    Write-Host ('[ERROR] ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
} finally {
    if (Test-Path $tmpDir) { Remove-Item -Path $tmpDir -Recurse -Force -ErrorAction SilentlyContinue }
}