# Build actual Windows CIM definitions in memory. No registration or publication.
$ErrorActionPreference = 'Stop'
$definitions = @{
    CogentiaAttractorHeartbeat = & "$PSScriptRoot\ops\install-attractor-heartbeat-windows.ps1" -EnvFile $PSCommandPath -DefinitionOnly
    CogentiaNavigationExtensionConvergence = & "$PSScriptRoot\ops\install-navigation-convergence-windows.ps1" -DefinitionOnly
}
foreach ($name in $definitions.Keys) {
    $def = $definitions[$name]
    if ($def.TaskName -ne $name -or $def.Principal.LogonType -ne 'S4U' -or
        $def.Principal.RunLevel -ne 'Limited' -or
        $def.Principal.UserId -ne [Security.Principal.WindowsIdentity]::GetCurrent().Name -or
        $def.Action.Execute -notlike '*\node.exe' -or $def.Trigger.Count -ne 2 -or
        $def.Trigger.Repetition.Interval -notcontains 'PT3M') { throw "Invalid task $name" }
    Write-Host "PASS $name S4U Limited PT3M"
}
