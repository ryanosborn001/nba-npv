# Daily NPV run on Windows, started by Task Scheduler (scripts/install_schedule.ps1). Logs go to logs/.
$project = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $project
New-Item -ItemType Directory -Force logs | Out-Null

# Keep the PC awake until the run finishes (downloads stall while it sleeps)
Add-Type -Namespace Npv -Name Power -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);'
[void][Npv.Power]::SetThreadExecutionState([uint32]2147483649)

$cmd = Get-Command Rscript -ErrorAction SilentlyContinue
$rscript = if ($cmd) { $cmd.Source } else { Join-Path $env:USERPROFILE 'R\R-4.5.1\bin\Rscript.exe' }
$log = "logs\daily_$(Get-Date -Format 'yyyy-MM').log"
# cmd does the redirect: PowerShell 5.1 turns R's normal messages into errors
cmd /c "`"`"$rscript`" run_pipeline.R >> `"$log`" 2>&1`""
$code = $LASTEXITCODE
[void][Npv.Power]::SetThreadExecutionState([uint32]2147483648)

if ($code -ne 0) {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $n = New-Object System.Windows.Forms.NotifyIcon
  $n.Icon = [System.Drawing.SystemIcons]::Warning
  $n.Visible = $true
  $n.ShowBalloonTip(10000, 'NPV: run failed', 'See logs in the NBA NPV folder', 'Warning')
  Start-Sleep -Seconds 10
  $n.Dispose()
}
exit $code
