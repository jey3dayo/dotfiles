$ErrorActionPreference = "Stop"

$configRoot = if ($env:XDG_CONFIG_HOME) { $env:XDG_CONFIG_HOME } else { Join-Path $HOME ".config" }
$envFile = Join-Path $configRoot ".env"
$envKeys = Join-Path $configRoot ".env.keys"
$envLocal = Join-Path $configRoot ".env.local"
$tempFile = "$envLocal.tmp.$([guid]::NewGuid())"
$opDotenvKeysVault = if ($env:OP_DOTENV_KEYS_VAULT) { $env:OP_DOTENV_KEYS_VAULT } else { "Automation" }
$previousMiseEnv = $env:MISE_ENV
$usingWindowsMiseEnv = $false

function Write-Critical {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Message
  )

  [Console]::Error.WriteLine("")
  [Console]::Error.WriteLine("❌ CRITICAL: $Message")
  [Console]::Error.WriteLine("")
}

function Set-OwnerOnlyFileAcl {
  param(
    [Parameter(Mandatory = $true)]
    [string]$Path
  )

  $currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
  $acl = New-Object System.Security.AccessControl.FileSecurity
  $acl.SetAccessRuleProtection($true, $false)
  $rule = New-Object System.Security.AccessControl.FileSystemAccessRule(
    $currentUser,
    [System.Security.AccessControl.FileSystemRights]::FullControl,
    [System.Security.AccessControl.AccessControlType]::Allow
  )
  $acl.SetAccessRule($rule)
  # Write only the DACL: Set-Acl also writes the SACL, which needs SeSecurityPrivilege.
  # Keep comments ASCII-only: Windows PowerShell 5.1 reads BOM-less scripts as the ANSI code page.
  $item = New-Object System.IO.FileInfo $Path
  if ($PSVersionTable.PSEdition -eq "Core") {
    [System.IO.FileSystemAclExtensions]::SetAccessControl($item, $acl)
  } else {
    $item.SetAccessControl($acl)
  }
}

if (-not (Test-Path -LiteralPath $envFile)) {
  Write-Critical "$envFile not found"
  exit 1
}

if (-not (Test-Path -LiteralPath $envKeys)) {
  Write-Critical "$envKeys not found"
  [Console]::Error.WriteLine("Restore from 1Password:")
  [Console]::Error.WriteLine("  op document get "".env.keys | dotfiles"" --vault ""$opDotenvKeysVault"" --output ""$envKeys""")
  [Console]::Error.WriteLine("")
  exit 1
}

$onWindows = [System.Environment]::OSVersion.Platform -eq [System.PlatformID]::Win32NT
if ($onWindows) {
  Remove-Item Env:MISE_CONFIG_FILE, Env:MISE_GLOBAL_CONFIG_FILE -ErrorAction SilentlyContinue
  $managedMiseTokens = @("macos", "bun", "interactive", "dev", "dev-posix", "dev-windows", "server-pi", "ci", "shared", "workstation", "workstation-unix", "workstation-windows")
  $miseEnvironmentTokens = @($env:MISE_ENV -split "," | Where-Object { $_ -and ($managedMiseTokens -notcontains $_) })
  # Windows: bun,interactive,dev,dev-windows (entry goes last)
  foreach ($requiredToken in @("bun", "interactive", "dev", "dev-windows")) {
    if ($miseEnvironmentTokens -notcontains $requiredToken) {
      $miseEnvironmentTokens += $requiredToken
    }
  }
  $newMiseEnv = ($miseEnvironmentTokens -join ",")
  if ($newMiseEnv -ne $env:MISE_ENV) {
    $env:MISE_ENV = $newMiseEnv
    $usingWindowsMiseEnv = $true
  }
}

$dotenvx = Get-Command dotenvx -ErrorAction SilentlyContinue
if ($null -eq $dotenvx) {
  Write-Critical "dotenvx not found"
  [Console]::Error.WriteLine("Install with: mise install")
  [Console]::Error.WriteLine("")
  exit 1
}

if (Test-Path -LiteralPath $envLocal) {
  $envInfo = Get-Item -Force -LiteralPath $envFile
  $localInfo = Get-Item -Force -LiteralPath $envLocal
  if ($envInfo.LastWriteTimeUtc -le $localInfo.LastWriteTimeUtc) {
    exit 0
  }
  Write-Output "Updating .env.local (detected changes in .env)..."
} else {
  Write-Output "Generating .env.local for the first time..."
}

try {
  $output = & $dotenvx.Source decrypt -f $envFile -fk $envKeys --stdout 2>$null
  if ($LASTEXITCODE -ne 0) {
    throw "decrypt failed"
  }

  # Create an empty temp file first, harden ACL while empty, then write plaintext.
  if ($onWindows) {
    [System.IO.File]::WriteAllText($tempFile, "", (New-Object System.Text.UTF8Encoding($false)))
    Set-OwnerOnlyFileAcl -Path $tempFile
  } else {
    $options = [System.IO.FileStreamOptions]::new()
    $options.Mode = "CreateNew"
    $options.Access = "Write"
    $options.UnixCreateMode = "UserRead, UserWrite"
    [System.IO.File]::Open($tempFile, $options).Dispose()
  }
  [System.IO.File]::WriteAllText($tempFile, ($output -join [Environment]::NewLine), (New-Object System.Text.UTF8Encoding($false)))
  Move-Item -LiteralPath $tempFile -Destination $envLocal -Force
  if ($onWindows) {
    Set-OwnerOnlyFileAcl -Path $envLocal
  }
  Write-Output "✓ .env.local updated successfully"
} catch {
  Remove-Item -LiteralPath $tempFile -Force -ErrorAction SilentlyContinue
  Write-Critical "Failed to decrypt .env"
  [Console]::Error.WriteLine("Check that .env.keys contains the correct private key.")
  [Console]::Error.WriteLine("")
  exit 1
} finally {
  if ($usingWindowsMiseEnv) {
    if ($null -eq $previousMiseEnv) {
      Remove-Item Env:MISE_ENV -ErrorAction SilentlyContinue
    } else {
      $env:MISE_ENV = $previousMiseEnv
    }
  }
}
