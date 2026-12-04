# Pexi weekly numbers, run by the scheduled task "PexiWeeklyNumbers" every Monday (routine R1).
# Writes docs\distribution\weekly\<monday>.md for the last full week and shows a Windows notice either way:
# the headline numbers when it worked, the reason when it did not. A run that cannot start is a failure too.
# ASCII only (Windows PowerShell 5.1 reads scripts in the system codepage).

$ErrorActionPreference = 'Stop'
$repo = 'C:\shin'
$log = Join-Path $repo 'docs\distribution\weekly\last-run.log'

function Show-Notice([string]$text) {
  try {
    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] > $null
    $x = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent(1)
    $x.GetElementsByTagName('text')[0].AppendChild($x.CreateTextNode($text.Substring(0, [Math]::Min(200, $text.Length)))) > $null
    [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Pexi').Show([Windows.UI.Notifications.ToastNotification]::new($x))
  } catch { }
}

try {
  $env:WEEKLY_QUIET = '1'
  $node = (Get-Command node -ErrorAction Stop).Source
  $env:NODE_NO_WARNINGS = '1'
  # PowerShell 5.1 turns any stderr line from a native program into an error under Stop, so the call runs under Continue.
  $ErrorActionPreference = 'Continue'
  $out = & $node (Join-Path $repo 'scripts\distribution\weekly.mjs') 2>&1 | Out-String
  $code = $LASTEXITCODE
  $ErrorActionPreference = 'Stop'
  Set-Content -Path $log -Value ("{0} exit {1}`r`n{2}" -f (Get-Date -Format s), $code, $out) -Encoding utf8
  if ($code -ne 0) { Show-Notice ("Pexi weekly numbers FAILED (exit $code). See docs\distribution\weekly\last-run.log"); exit $code }
  $report = Get-ChildItem (Join-Path $repo 'docs\distribution\weekly') -Filter '20*.md' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  $text = Get-Content $report.FullName -Raw
  $new = if ($text -match '\| New devices \| (\d+)') { $Matches[1] } else { '?' }
  $verdict = if ($text -match '\| First verdict \(a scan answered\) \| (\d+)') { $Matches[1] } else { '?' }
  Show-Notice ("Pexi week: $new new strangers, $verdict got a first answer. Report: $($report.Name)")
  exit 0
} catch {
  Set-Content -Path $log -Value ("{0} could not run: {1}" -f (Get-Date -Format s), $_) -Encoding utf8
  Show-Notice ("Pexi weekly numbers could not run: $_")
  exit 1
}
