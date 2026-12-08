param(
  [Parameter(Mandatory)][ValidateSet('Install','Verify','Remove')][string]$Mode,
  [Parameter(Mandatory)][string]$Workspace,
  [DayOfWeek]$Day = 'Monday',
  [datetime]$At = '09:00',
  [string]$Node = (Get-Command node -CommandType Application | Select-Object -First 1 -ExpandProperty Source)
)
$ErrorActionPreference = 'Stop'
$folder = (Resolve-Path -LiteralPath $Workspace).Path
$entry = Join-Path $PSScriptRoot 'workspace.mjs'
if (!(Test-Path -LiteralPath (Join-Path $folder 'site.json'))) { throw 'Initialize the workspace first.' }
$hash = [System.Security.Cryptography.SHA256]::Create()
try { $bytes = $hash.ComputeHash([Text.Encoding]::UTF8.GetBytes($folder.ToLowerInvariant())) } finally { $hash.Dispose() }
$name = 'STFA-local-' + ([BitConverter]::ToString($bytes,0,10) -replace '-','')
$marker = "SEO Tools for Agents local refresh for $folder"
$task = Get-ScheduledTask -TaskName $name -TaskPath '\' -ErrorAction SilentlyContinue
if ($task -and $task.Description -ne $marker) { throw "Task name already in use: $name" }
function Save-Status {
  $info = Get-ScheduledTaskInfo -TaskName $name
  if ($info.NextRunTime -le (Get-Date)) { throw 'No future run returned by Windows Task Scheduler.' }
  $config = Get-Content -LiteralPath (Join-Path $folder 'site.json') -Raw | ConvertFrom-Json
  $scope = if ($config.googleAuth -eq 'application-default') { 'Public page and configured Google properties, using this Windows account.' } else { 'Public page only. Google figures retain the dates of the last agent import.' }
  $payload = [ordered]@{name=$name;verifiedAt=[datetime]::UtcNow.ToString('o');nextRun=$info.NextRunTime.ToUniversalTime().ToString('o');scope=$scope} | ConvertTo-Json
  $file = Join-Path $folder 'schedule.json'
  $tmp = "$file.$([guid]::NewGuid()).tmp"
  [IO.File]::WriteAllText($tmp,$payload,[Text.UTF8Encoding]::new($false))
  Move-Item -LiteralPath $tmp -Destination $file -Force
}
if ($Mode -eq 'Install') {
  if ($task) { throw "Already installed. Use Verify, or Remove before changing the schedule: $name" }
  $arguments = '"{0}" scheduled "{1}" {2}' -f $entry,$folder,$name
  $action = New-ScheduledTaskAction -Execute $Node -Argument $arguments
  $trigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek $Day -At $At
  $settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 5)
  Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Settings $settings -Description $marker | Out-Null
  Write-Output "Installed $name. Run Verify to exercise the task under its scheduled identity."
  return
}
if (!$task) { throw "Schedule is not installed: $name" }
if ($Mode -eq 'Remove') {
  Unregister-ScheduledTask -TaskName $name -Confirm:$false
  $file = Join-Path $folder 'schedule.json'
  if (Test-Path -LiteralPath $file) { Remove-Item -LiteralPath $file }
  & $Node $entry render $folder
  exit $LASTEXITCODE
}
$before = (Get-ScheduledTaskInfo -TaskName $name).LastRunTime
$started = Get-Date
Start-ScheduledTask -TaskName $name
do {
  Start-Sleep -Seconds 1
  $info = Get-ScheduledTaskInfo -TaskName $name
  $state = (Get-ScheduledTask -TaskName $name).State
  if ((Get-Date) -gt $started.AddMinutes(3)) { throw 'Scheduled refresh timed out.' }
} until ($info.LastRunTime -gt $before -and $state -ne 'Running' -and $state -ne 'Queued')
if ($info.LastTaskResult -ne 0) { throw "Scheduled refresh failed with result $($info.LastTaskResult)." }
$recent = Get-ChildItem -LiteralPath (Join-Path $folder 'checks') -Filter '*.json' | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1
if (!$recent -or $recent.LastWriteTimeUtc -lt $started.ToUniversalTime().AddSeconds(-1)) { throw 'The scheduler returned without writing a new page check.' }
Save-Status
& $Node $entry render $folder
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Output "Verified $name. Next local run: $($info.NextRunTime)"
