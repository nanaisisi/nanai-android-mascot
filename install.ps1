<#
.SYNOPSIS
    Nanai Android Mascot (nam) Windows installer script.
.DESCRIPTION
    Downloads the latest (or specified) release from GitHub Releases,
    verifies SHA-256 checksums when SHA256SUMS.txt is present, and installs
    either the NSIS desktop installer (default) or the portable ZIP archive.
.EXAMPLE
    irm https://github.com/nanaisisi/nanai-android-mascot/releases/latest/download/install.ps1 | iex
.EXAMPLE
    .\install.ps1 -Portable -InstallDir "$env:LOCALAPPDATA\Programs\nanai-android-mascot"
#>
[CmdletBinding()]
param(
    [string]$Version = $(if ($env:NAM_VERSION) { $env:NAM_VERSION } else { "latest" }),
    [switch]$Portable = $(if ($env:NAM_INSTALL_PORTABLE -eq "1") { $true } else { $false }),
    [string]$InstallDir = $(if ($env:NAM_INSTALL_DIR) { $env:NAM_INSTALL_DIR } else { Join-Path $env:LOCALAPPDATA "Programs\nanai-android-mascot" }),
    [switch]$NoPath
)

$ErrorActionPreference = "Stop"
$Repo = "nanaisisi/nanai-android-mascot"
$Headers = @{
    "User-Agent" = "nanai-installer-ps1"
    "Accept"     = "application/vnd.github+json"
}

if ([Net.ServicePointManager]::SecurityProtocol -notmatch "Tls12") {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
}

$ApiUrl = if ($Version -eq "latest") {
    "https://api.github.com/repos/$Repo/releases/latest"
} else {
    $Tag = if ($Version.StartsWith("v")) { $Version } else { "v$Version" }
    "https://api.github.com/repos/$Repo/releases/tags/$Tag"
}

Write-Host "Fetching release metadata from $ApiUrl ..."
$Release = Invoke-RestMethod -Uri $ApiUrl -Headers $Headers
if (-not $Release -or -not $Release.assets) {
    throw "No release assets found for version '$Version'."
}

$TargetAsset = if ($Portable) {
    $Release.assets | Where-Object { $_.name -like "*-windows-x86_64-portable.zip" } | Select-Object -First 1
} else {
    $Asset = $Release.assets | Where-Object { $_.name -like "*-setup.exe" } | Select-Object -First 1
    if (-not $Asset) {
        $Asset = $Release.assets | Where-Object { $_.name -like "*.msi" } | Select-Object -First 1
    }
    $Asset
}

if (-not $TargetAsset) {
    throw "Matching Windows release asset not found in release $($Release.tag_name)."
}

$TempDir = Join-Path ([System.IO.Path]::GetTempPath()) ("nanai-install-" + [System.Guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $TempDir -Force | Out-Null

try {
    $AssetPath = Join-Path $TempDir $TargetAsset.name
    Write-Host "Downloading $($TargetAsset.name) ..."
    Invoke-WebRequest -Uri $TargetAsset.browser_download_url -OutFile $AssetPath -UseBasicParsing

    $SumsAsset = $Release.assets | Where-Object { $_.name -eq "SHA256SUMS.txt" } | Select-Object -First 1
    if ($SumsAsset) {
        $SumsPath = Join-Path $TempDir "SHA256SUMS.txt"
        Invoke-WebRequest -Uri $SumsAsset.browser_download_url -OutFile $SumsPath -UseBasicParsing
        $ExpectedLine = Get-Content -Path $SumsPath | Where-Object { $_ -match ([regex]::Escape($TargetAsset.name) + "$") } | Select-Object -First 1
        if ($ExpectedLine) {
            $ExpectedHash = ($ExpectedLine -split "\s+")[0].Trim().ToLowerInvariant()
            $ActualHash = (Get-FileHash -Path $AssetPath -Algorithm SHA256).Hash.ToLowerInvariant()
            if ($ActualHash -ne $ExpectedHash) {
                throw "SHA-256 mismatch for $($TargetAsset.name): expected $ExpectedHash, got $ActualHash"
            }
            Write-Host "SHA-256 verified ($ActualHash)."
        }
    }

    if ($Portable) {
        $ExtractTmp = Join-Path $TempDir "extracted"
        Expand-Archive -Path $AssetPath -DestinationPath $ExtractTmp -Force

        $TopEntries = Get-ChildItem -Path $ExtractTmp
        $SourceDir = if ($TopEntries.Count -eq 1 -and $TopEntries[0].PSIsContainer) {
            $TopEntries[0].FullName
        } else {
            $ExtractTmp
        }

        New-Item -ItemType Directory -Path $InstallDir -Force | Out-Null
        Copy-Item -Path (Join-Path $SourceDir "*") -Destination $InstallDir -Recurse -Force

        $PortableMarker = Join-Path $InstallDir ".portable"
        if (-not (Test-Path $PortableMarker)) {
            New-Item -ItemType File -Path $PortableMarker -Force | Out-Null
        }

        if (-not $NoPath) {
            $UserPath = [Environment]::GetEnvironmentVariable("Path", "User")
            $PathEntries = if ($UserPath) { $UserPath -split ";" | Where-Object { $_ -ne "" } } else { @() }
            if ($PathEntries -notcontains $InstallDir) {
                $NewUserPath = ($PathEntries + $InstallDir) -join ";"
                [Environment]::SetEnvironmentVariable("Path", $NewUserPath, "User")
                Write-Host "Added '$InstallDir' to User PATH. Restart your terminal to apply."
            }
        }

        Write-Host "Portable installation completed at: $InstallDir"
    } else {
        Write-Host "Launching installer: $($TargetAsset.name) ..."
        $Proc = Start-Process -FilePath $AssetPath -Wait -PassThru
        if ($Proc.ExitCode -ne 0) {
            throw "Installer exited with code $($Proc.ExitCode)."
        }
        Write-Host "Installation completed."
    }
} finally {
    if (Test-Path $TempDir) {
        Remove-Item -Path $TempDir -Recurse -Force -ErrorAction SilentlyContinue
    }
}
