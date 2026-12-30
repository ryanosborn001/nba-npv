' Runs run_daily.ps1 with no window at all, and passes on its exit code. Task Scheduler starts this (install_schedule.ps1).
' PowerShell's own "-WindowStyle Hidden" still opens a Windows Terminal window, and closing that window stopped the update.
here = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
WScript.Quit CreateObject("WScript.Shell").Run("powershell.exe -NoProfile -ExecutionPolicy Bypass -File """ & here & "\run_daily.ps1""", 0, True)
