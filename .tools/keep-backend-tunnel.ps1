$guard = [System.Threading.Mutex]::new($false, 'Local\JahanBastanBackendTunnel')
try { $acquired = $guard.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $acquired = $true }
if (-not $acquired) { exit 0 }
$owned = $null
$failures = 0
$logDir = Join-Path $PSScriptRoot 'logs'
New-Item -ItemType Directory -Force $logDir | Out-Null
try {
    while ($true) {
        $listener = Get-NetTCPConnection -LocalPort 18000 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
        if (-not $listener) {
            # SSH may still be authenticating after the first five-second wait.
            # Let the connection finish before replacing the owned process.
            if ($owned -and -not $owned.HasExited -and ((Get-Date) - $owned.StartTime).TotalSeconds -lt 30) {
                Start-Sleep -Seconds 3
                continue
            }
            if ($owned -and -not $owned.HasExited) { Stop-Process -Id $owned.Id -ErrorAction SilentlyContinue }
            $owned = Start-Process ssh -ArgumentList '-N -o BatchMode=yes -o ConnectTimeout=10 -o ExitOnForwardFailure=yes -o ServerAliveInterval=10 -o ServerAliveCountMax=2 -L 127.0.0.1:18000:127.0.0.1:8000 jahanbastan' -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logDir 'ssh.out.log') -RedirectStandardError (Join-Path $logDir 'ssh.error.log')
            $failures = 0
            Start-Sleep -Seconds 5
            continue
        }
        try {
            $health = Invoke-RestMethod 'http://127.0.0.1:18000/api/v1/faqs?pageSize=1' -TimeoutSec 5
            if ($null -eq $health.items) { throw 'Unexpected API health response' }
            $failures = 0
        } catch { $failures++ }
        if ($failures -ge 3) {
            $process = Get-CimInstance Win32_Process -Filter "ProcessId = $($listener.OwningProcess)"
            # Only replace this project's known tunnel, never an unrelated port owner.
            if ($process.Name -eq 'ssh.exe' -and $process.CommandLine -match '127\.0\.0\.1:18000:127\.0\.0\.1:8000' -and $process.CommandLine -match 'jahanbastan') {
                Add-Content (Join-Path $logDir 'recovery.log') "$(Get-Date -Format o) Restarting unresponsive backend tunnel."
                Stop-Process -Id $process.ProcessId -ErrorAction SilentlyContinue
            }
            $failures = 0
        }
        Start-Sleep -Seconds 3
    }
} finally {
    if ($owned -and -not $owned.HasExited) { Stop-Process -Id $owned.Id -ErrorAction SilentlyContinue }
    $guard.ReleaseMutex()
    $guard.Dispose()
}
