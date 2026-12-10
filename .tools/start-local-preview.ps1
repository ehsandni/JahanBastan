$guard = [System.Threading.Mutex]::new($false, 'Local\JahanBastanLocalPreview')
try { $acquired = $guard.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $acquired = $true }
if (-not $acquired) { Write-Output 'Shared preview supervisor is already running.'; exit 0 }
$projectRoot = Split-Path $PSScriptRoot
$frontend = Join-Path $projectRoot 'frontend'
$node = (Get-Command node -ErrorAction Stop).Source
$shell = (Get-Process -Id $PID).Path
$tunnel = $null
$logDir = Join-Path $PSScriptRoot 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
try {
    while ($true) {
        if (-not $tunnel -or $tunnel.HasExited) {
            $existingTunnel = Get-CimInstance Win32_Process | Where-Object { $_.Name -in @('pwsh.exe', 'powershell.exe') -and $_.CommandLine -match '(?i)-File\s+.*keep-backend-tunnel\.ps1' } | Select-Object -First 1
            if ($existingTunnel) {
                $tunnel = Get-Process -Id $existingTunnel.ProcessId -ErrorAction SilentlyContinue
            } else {
                $tunnel = Start-Process $shell -ArgumentList "-NoProfile -File `"$(Join-Path $PSScriptRoot 'keep-backend-tunnel.ps1')`"" -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logDir 'tunnel.out.log') -RedirectStandardError (Join-Path $logDir 'tunnel.error.log')
            }
        }
        $listener = Get-NetTCPConnection -LocalPort 3100 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($listener) {
            $owner = Get-CimInstance Win32_Process -Filter "ProcessId = $($listener.OwningProcess)"
            if ($owner.Name -ne 'node.exe' -or $owner.CommandLine -notlike "*$frontend*start-server.js*") {
                throw 'Port 3100 belongs to another process; refusing to replace it.'
            }
        } else {
            # A dev process stopped mid-compile can leave an inconsistent module
            # cache. Archive it only while port 3100 is free, never while serving.
            $cache = [System.IO.Path]::GetFullPath((Join-Path $frontend '.next-local'))
            $expected = [System.IO.Path]::GetFullPath($frontend) + [System.IO.Path]::DirectorySeparatorChar
            if (-not $cache.StartsWith($expected, [System.StringComparison]::OrdinalIgnoreCase)) { throw 'Cache path escaped frontend workspace' }
            if (Test-Path -LiteralPath $cache) {
                $archiveDir = Join-Path $PSScriptRoot 'build-backups'
                New-Item -ItemType Directory -Force $archiveDir | Out-Null
                $archive = [System.IO.Path]::GetFullPath((Join-Path $archiveDir (Get-Date -Format 'yyyyMMdd-HHmmss-fff')))
                if (-not $archive.StartsWith([System.IO.Path]::GetFullPath($archiveDir) + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase)) { throw 'Invalid cache archive path' }
                Move-Item -LiteralPath $cache -Destination $archive
                Get-ChildItem -LiteralPath $archiveDir -Directory | Sort-Object Name -Descending | Select-Object -Skip 2 | ForEach-Object {
                    $oldCache = [System.IO.Path]::GetFullPath($_.FullName)
                    $allowed = [System.IO.Path]::GetFullPath($archiveDir) + [System.IO.Path]::DirectorySeparatorChar
                    if ($oldCache.StartsWith($allowed, [System.StringComparison]::OrdinalIgnoreCase) -and $_.Name -match '^\d{8}-\d{6}-\d{3}$' -and -not $_.LinkType) {
                        Remove-Item -LiteralPath $oldCache -Recurse -Force
                    }
                }
            }
            Add-Content (Join-Path $logDir 'recovery.log') "$(Get-Date -Format o) Starting shared Next development server."
            Start-Process $node -ArgumentList 'node_modules/next/dist/bin/next dev --webpack --hostname 127.0.0.1 --port 3100' -WorkingDirectory $frontend -WindowStyle Hidden -RedirectStandardOutput (Join-Path $logDir 'next.out.log') -RedirectStandardError (Join-Path $logDir 'next.error.log')
            Start-Sleep -Seconds 5
        }
        Start-Sleep -Seconds 3
    }
} finally {
    $guard.ReleaseMutex()
    $guard.Dispose()
}
