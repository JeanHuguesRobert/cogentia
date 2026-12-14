# Install the owner checkout observer. Operium reads its receipt.
param([switch]$DefinitionOnly)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'lib\register-hidden-node-task.ps1')
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$scriptPath = Join-Path $PSScriptRoot 'reconcile-navigation-checkout.mjs'
$receipt = Join-Path $env:LOCALAPPDATA 'Cogentia\navigation-convergence-latest.json'
$principal = New-BackgroundTaskPrincipal
$action = New-ScheduledTaskAction -Execute (Get-Command node.exe).Source `
    -Argument ('"{0}" "{1}" "{2}"' -f $scriptPath, $root, $receipt) -WorkingDirectory $root
$logon = New-ScheduledTaskTrigger -AtLogOn -User $principal.UserId
$repeat = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) `
    -RepetitionInterval (New-TimeSpan -Minutes 3)
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
    -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 2)
$options = @{
    TaskName = 'CogentiaNavigationExtensionConvergence'
    Principal = $principal
    Action = $action
    Trigger = @($repeat, $logon)
    Settings = $settings
}
if ($DefinitionOnly) { return $options }
Register-ScheduledTask @options -Force
