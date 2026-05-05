param(
  [string]$ProjectPath = "D:\workplace\openclaw-trae\runs\account_1\T001",
  [int]$Port = 8787,
  [string]$RuntimeDir = "$env:APPDATA\npm\node_modules\traeclaw\runtime\traeapi",
  [string]$NodePath = "",
  [int]$DebugPort = 9333,
  [int]$UiSettleSeconds = 20,
  [switch]$ForceFresh,
  [switch]$Foreground
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $RuntimeDir)) {
  throw "TraeClaw runtime not found: $RuntimeDir. Install with: npm install -g traeclaw"
}

if (-not (Test-Path $ProjectPath)) {
  New-Item -ItemType Directory -Force -Path $ProjectPath | Out-Null
}

if ([string]::IsNullOrWhiteSpace($NodePath)) {
  $nodeCommand = Get-Command "node.exe" -ErrorAction SilentlyContinue
  if ($nodeCommand) {
    $NodePath = $nodeCommand.Source
  }
}

if ([string]::IsNullOrWhiteSpace($NodePath)) {
  $nodeCandidates = @(
    "$env:ProgramFiles\nodejs\node.exe",
    "$env:ProgramW6432\nodejs\node.exe",
    "D:\Program Files\nodejs\node.exe",
    "C:\Program Files\nodejs\node.exe"
  )
  foreach ($candidate in $nodeCandidates) {
    if ($candidate -and (Test-Path -LiteralPath $candidate)) {
      $NodePath = $candidate
      break
    }
  }
}

if ([string]::IsNullOrWhiteSpace($NodePath) -or -not (Test-Path -LiteralPath $NodePath)) {
  throw "Node.js not found. Install Node.js or pass -NodePath 'D:\Program Files\nodejs\node.exe'."
}

$envFile = Join-Path $RuntimeDir ".env"
$forceFreshValue = if ($ForceFresh) { "1" } else { "0" }
$settings = [ordered]@{
  "TRAE_BIN" = "d:\Program Files\Trae CN\Trae CN.exe"
  "TRAE_PROJECT_PATH" = $ProjectPath
  "TRAE_QUICKSTART_PROJECT_PATH" = $ProjectPath
  "TRAE_QUICKSTART_FORCE_FRESH_WINDOW" = $forceFreshValue
  "TRAE_QUICKSTART_USE_ISOLATED_PROFILE" = "0"
  "TRAE_QUICKSTART_REMOTE_DEBUGGING_PORT" = [string]$DebugPort
  "TRAE_REMOTE_DEBUGGING_PORT" = [string]$DebugPort
  "TRAE_QUICKSTART_OPEN_CHAT" = "0"
  "TRAE_RESPONSE_TIMEOUT_MS" = "600000"
  "TRAE_SESSION_PREPARE_TIMEOUT_MS" = "20000"
  "HOST" = "127.0.0.1"
  "PORT" = [string]$Port
}

$existing = @{}
if (Test-Path $envFile) {
  Get-Content -LiteralPath $envFile | ForEach-Object {
    if ($_ -match '^\s*([^#][^=]+?)\s*=(.*)$') {
      $existing[$matches[1].Trim()] = $matches[2].Trim()
    }
  }
}
foreach ($key in $settings.Keys) {
  $existing[$key] = $settings[$key]
}
$lines = foreach ($key in $existing.Keys) {
  "$key=$($existing[$key])"
}
Set-Content -LiteralPath $envFile -Value $lines -Encoding UTF8

function Test-TraeCdpReady {
  param([int]$RemoteDebuggingPort)

  try {
    Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$RemoteDebuggingPort/json/version" -TimeoutSec 2 | Out-Null
    return $true
  } catch {
    return $false
  }
}

function Wait-TraeCdpReady {
  param(
    [int]$RemoteDebuggingPort,
    [int]$TimeoutSeconds = 45
  )

  $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
  while ((Get-Date) -lt $deadline) {
    if (Test-TraeCdpReady -RemoteDebuggingPort $RemoteDebuggingPort) {
      return $true
    }
    Start-Sleep -Milliseconds 500
  }
  return $false
}

function Convert-WindowsPathToWslNeedle {
  param([string]$WindowsPath)

  if ($WindowsPath -match '^([A-Za-z]):\\(.*)$') {
    $drive = $matches[1].ToLowerInvariant()
    $rest = $matches[2].Replace('\', '/')
    return "/mnt/$drive/$rest"
  }
  return $WindowsPath.Replace('\', '/')
}

function Stop-ExistingAutomationProcesses {
  if (-not $ForceFresh) {
    return
  }

  $currentPid = $PID
  $projectNeedle = $ProjectPath.ToLowerInvariant()
  $projectWslNeedle = (Convert-WindowsPathToWslNeedle -WindowsPath $ProjectPath).ToLowerInvariant()
  $targets = Get-CimInstance Win32_Process | Where-Object {
    $commandLine = ([string]$_.CommandLine).ToLowerInvariant()
    $_.ProcessId -ne $currentPid -and (
      ($_.Name -eq "node.exe" -and $commandLine.Contains("scripts\start-gateway.js")) -or
      ($_.Name -eq "powershell.exe" -and $commandLine.Contains("start-traeclaw-windows.ps1")) -or
      ($_.Name -eq "wsl.exe" -and ($commandLine.Contains($projectNeedle) -or $commandLine.Contains($projectWslNeedle)))
    )
  }

  foreach ($target in $targets) {
    try {
      Stop-Process -Id $target.ProcessId -Force -ErrorAction SilentlyContinue
    } catch {
      Write-Warning "Failed to stop process $($target.ProcessId): $($_.Exception.Message)"
    }
  }

  if ($targets) {
    Start-Sleep -Seconds 2
  }
}

function Start-TraeWindowForAutomation {
  $traeCli = $settings["TRAE_BIN"]
  if (-not (Test-Path -LiteralPath $traeCli)) {
    throw "Trae executable not found: $traeCli"
  }

  if (-not $ForceFresh -and (Test-TraeCdpReady -RemoteDebuggingPort $DebugPort)) {
    return
  }

  Get-Process -Name "Trae CN" -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Seconds 2
  Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
  Start-Process `
    -FilePath $traeCli `
    -ArgumentList @("--remote-debugging-port=$DebugPort", "--new-window", $ProjectPath) `
    -WorkingDirectory (Split-Path -Parent $traeCli) `
    -WindowStyle Minimized | Out-Null

  if (-not (Wait-TraeCdpReady -RemoteDebuggingPort $DebugPort)) {
    throw "Trae did not expose CDP on port $DebugPort."
  }
}

function Start-TraeClawGateway {
  Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
  $env:TRAE_REMOTE_DEBUGGING_PORT = [string]$DebugPort
  $env:TRAE_PROJECT_PATH = $ProjectPath
  $env:TRAE_CDP_TARGET_TITLE_CONTAINS = ""
  $env:HOST = "127.0.0.1"
  $env:PORT = [string]$Port

  $gateway = Start-Process `
    -FilePath $NodePath `
    -ArgumentList @("scripts\start-gateway.js") `
    -WorkingDirectory $RuntimeDir `
    -NoNewWindow `
    -Wait `
    -PassThru
  if ($gateway.ExitCode -ne 0 -and $null -ne $gateway.ExitCode) {
    exit $gateway.ExitCode
  }
}

if ($Foreground) {
  Stop-ExistingAutomationProcesses
  Start-TraeWindowForAutomation
  if ($UiSettleSeconds -gt 0) {
    Start-Sleep -Seconds $UiSettleSeconds
  }
  Start-TraeClawGateway
  exit $LASTEXITCODE
}

$scriptPath = $MyInvocation.MyCommand.Path
$argsList = @(
  "-NoExit",
  "-ExecutionPolicy", "Bypass",
  "-File", "`"$scriptPath`"",
  "-ProjectPath", "`"$ProjectPath`"",
  "-Port", "$Port",
  "-RuntimeDir", "`"$RuntimeDir`"",
  "-NodePath", "`"$NodePath`"",
  "-DebugPort", "$DebugPort",
  "-UiSettleSeconds", "$UiSettleSeconds"
)
if ($ForceFresh) {
  $argsList += "-ForceFresh"
}
$argsList += @(
  "-Foreground"
)

Start-Process -FilePath "powershell.exe" -ArgumentList $argsList -WorkingDirectory $RuntimeDir -WindowStyle Minimized | Out-Null
Write-Output "Started TraeClaw quickstart for project: $ProjectPath"
Write-Output "Health: http://127.0.0.1:$Port/health"
Write-Output "Ready:  http://127.0.0.1:$Port/ready"
