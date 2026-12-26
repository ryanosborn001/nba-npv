# Install (or reinstall) the daily 6:10 pm run on Windows (the PC's clock must be on Melbourne time):
#   powershell -ExecutionPolicy Bypass -File scripts\install_schedule.ps1
# Remove it: add -Remove
# Only install this once the Mac's daily job is off. Never have both computers publishing.
param([switch]$Remove)
$name = 'NPV daily'
if ($Remove) { Unregister-ScheduledTask -TaskName $name -Confirm:$false; 'Daily NPV run removed.'; exit }
$script = Join-Path $PSScriptRoot 'run_daily.ps1'
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$script`""
$trigger = New-ScheduledTaskTrigger -Daily -At '18:10'
# StartWhenAvailable = run as soon as possible after a missed start
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 6)
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
"Daily NPV run installed: 6:10 pm every day ($script)"
