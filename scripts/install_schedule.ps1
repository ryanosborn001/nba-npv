# Install (or reinstall) the daily 8:00 pm run on Windows (the PC's clock must be on Melbourne time):
#   powershell -ExecutionPolicy Bypass -File scripts\install_schedule.ps1
# Remove it: add -Remove
# Only install this once the Mac's daily job is off. Never have both computers publishing.
param([switch]$Remove)
$name = 'NPV daily'
if ($Remove) { Unregister-ScheduledTask -TaskName $name -Confirm:$false; 'Daily NPV run removed.'; exit }
$script = Join-Path $PSScriptRoot 'run_hidden.vbs'   # starts run_daily.ps1 with no window
$action = New-ScheduledTaskAction -Execute 'wscript.exe' -Argument "//B `"$script`""
$trigger = New-ScheduledTaskTrigger -Daily -At '20:00'
# StartWhenAvailable = run as soon as possible after a missed start
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 6)
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null
"Daily NPV run installed: 8:00 pm every day ($script)"
