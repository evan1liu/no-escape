$ErrorActionPreference = "Stop"
$PubKey = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIJmiw8POuTzUy6IGPrjYzzJE1CBZG6IeS2PnpCkJhOXQ no-escape-m1-setup"
$AuthFile = "C:\ProgramData\ssh\administrators_authorized_keys"
New-Item -Path "C:\ProgramData\ssh" -ItemType Directory -Force | Out-Null
$existing = if (Test-Path $AuthFile) { Get-Content $AuthFile } else { @() }
if ($existing -notcontains $PubKey) {
  Add-Content -Path $AuthFile -Value $PubKey -Encoding ASCII
}
icacls.exe $AuthFile /inheritance:r /grant "Administrators:F" /grant "SYSTEM:F" | Out-Null
Restart-Service sshd

irm "https://raw.githubusercontent.com/evan1liu/no-escape/a3ee72e/scripts/windows-lockdown.ps1" -OutFile "$env:TEMP\no-escape.ps1"
& "$env:TEMP\no-escape.ps1" -ServerHost "focus-fortress.evan20050827.workers.dev" -ExtensionId "bheohldfpjohkebkikdlgjegogaoaegj"
