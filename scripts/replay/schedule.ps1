[CmdletBinding()]
param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$name = 'PBAVN-Harim-Replays'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..\..')).Path
$entry = Join-Path $PSScriptRoot 'run.py'
$folder = Join-Path $root '.audit\harim'
$current = Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue
if ($current -and -not $current.Actions[0].Arguments.Contains($entry)) {
    throw 'A different task already uses this name.'
}
if ($Remove) {
    if ($current) { Unregister-ScheduledTask -TaskName $name -Confirm:$false }
    return
}
$python = py -3.10 -c "import sys, pathlib, av, cv2, yt_dlp, numpy;print(pathlib.Path(sys.executable).with_name('pythonw.exe'))"
if (-not $python -or -not (Test-Path -LiteralPath $python)) { throw 'Replay Python environment unavailable' }
$null = Get-Command node
$arguments = '-X utf8 "' + $entry + '" "' + $folder + '" --scheduled --fetch --workers 3 --minutes 25'
$action = New-ScheduledTaskAction -Execute $python -Argument $arguments -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(30) -RepetitionInterval (New-TimeSpan -Minutes 30) -RepetitionDuration (New-TimeSpan -Days 14)
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 2) -StartWhenAvailable -RunOnlyIfNetworkAvailable
$principal = New-ScheduledTaskPrincipal -UserId ([Security.Principal.WindowsIdentity]::GetCurrent().Name) -LogonType Interactive -RunLevel Limited
if (!$current) {
    Register-ScheduledTask -TaskName $name -Description 'Process the Harim 2026 replay queue on AC power, resuming incomplete matches.' -Action $action -Trigger $trigger -Settings $settings -Principal $principal | Out-Null
}
Start-ScheduledTask -TaskName $name
Get-ScheduledTask -TaskName $name | Select-Object TaskName, State
