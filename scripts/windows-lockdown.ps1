#Requires -RunAsAdministrator
<#
.SYNOPSIS
  $0 Native Windows No Escape Lockdown (Zero Cold Turkey needed).
  Configures Chrome, Edge, and Brave Group Policy URLBlocklist, SafeSearch, No Incognito,
  force-installs the local on-device ML Vision Shield extension, disables browser DoH bypasses,
  and blocks raw DNS ports 53/853 so all traffic routes through No Escape DoH.
.EXAMPLE
  .\windows-lockdown.ps1 -ServerHost "no-escape.yourdomain.com" -ExtensionId "<32-char-crx-id>"
#>
param(
  [Parameter(Mandatory=$true)]
  [Alias("FocusHost")]
  [string]$ServerHost,
  [string]$ExtensionId = ""
)

$ErrorActionPreference = "Stop"
$DohUrl = "https://$ServerHost/dns-query/windows"
$UpdateUrl = "https://$ServerHost/ext/updates.xml"

$PermanentUrls = @(
  "youtube.com/shorts*",
  "m.youtube.com/shorts*",
  "instagram.com/*",
  "tiktok.com/*",
  "reddit.com/settings*",
  "www.reddit.com/settings*",
  "old.reddit.com/prefs*",
  "sh.reddit.com/settings*",
  "reddit.com/over18*",
  "reddit.com/r/nsfw*",
  "x.com/settings/content_you_see*",
  "twitter.com/settings/content_you_see*",
  "x.com/settings/search*",
  "mileroticos.com/*",
  "tryst.link/*",
  "civitai.com/*",
  "pixiv.net/*",
  "yandex.com/*",
  "yandex.ru/*",
  "search.brave.com/*"
)

foreach ($BrowserPath in @(
  "HKLM:\SOFTWARE\Policies\Google\Chrome",
  "HKLM:\SOFTWARE\Policies\Microsoft\Edge",
  "HKLM:\SOFTWARE\Policies\BraveSoftware\Brave"
)) {
  New-Item -Path $BrowserPath -Force | Out-Null
  # Force browser to use locked No Escape DoH directly (works across ALL Wi-Fi networks), lock SafeSearch, disable Incognito
  New-ItemProperty -Path $BrowserPath -Name "BuiltInDnsClientEnabled" -Value 1 -PropertyType DWord -Force | Out-Null
  New-ItemProperty -Path $BrowserPath -Name "DnsOverHttpsMode" -Value "secure" -PropertyType String -Force | Out-Null
  New-ItemProperty -Path $BrowserPath -Name "DnsOverHttpsTemplates" -Value $DohUrl -PropertyType String -Force | Out-Null
  New-ItemProperty -Path $BrowserPath -Name "ForceGoogleSafeSearch" -Value 1 -PropertyType DWord -Force | Out-Null
  New-ItemProperty -Path $BrowserPath -Name "IncognitoModeAvailability" -Value 1 -PropertyType DWord -Force | Out-Null

  # Force-install self-hosted local on-device ML NSFW Vision Shield extension (non-removable)
  if ($ExtensionId) {
    $ForcePath = Join-Path $BrowserPath "ExtensionInstallForcelist"
    New-Item -Path $ForcePath -Force | Out-Null
    New-ItemProperty -Path $ForcePath -Name "1" -Value "$ExtensionId;$UpdateUrl" -PropertyType String -Force | Out-Null

    $ExtSettings = "{`"$ExtensionId`":{`"installation_mode`":`"force_installed`",`"update_url`":`"$UpdateUrl`"}}"
    New-ItemProperty -Path $BrowserPath -Name "ExtensionSettings" -Value $ExtSettings -PropertyType String -Force | Out-Null
  }

  $BlockPath = Join-Path $BrowserPath "URLBlocklist"
  New-Item -Path $BlockPath -Force | Out-Null
  $i = 1
  foreach ($u in $PermanentUrls) {
    New-ItemProperty -Path $BlockPath -Name "$i" -Value $u -PropertyType String -Force | Out-Null
    $i++
  }
}

# Lock Firefox onto No Escape DoH directly too
New-Item -Path "HKLM:\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHttps" -Force | Out-Null
New-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHttps" -Name "Enabled" -Value 1 -PropertyType DWord -Force | Out-Null
New-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHttps" -Name "ProviderURL" -Value $DohUrl -PropertyType String -Force | Out-Null
New-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHttps" -Name "Locked" -Value 1 -PropertyType DWord -Force | Out-Null

# Temporarily clear DNS firewall blocks so we can resolve $ServerHost cleanly
foreach ($RuleName in @("NoEscape-Block-UDP-53", "NoEscape-Block-TCP-53", "NoEscape-Block-TCP-853")) {
  Remove-NetFirewallRule -DisplayName $RuleName -ErrorAction SilentlyContinue
}

# Resolve $ServerHost IPv4 addresses (fallback to Cloudflare edge IPs) and pin in hosts for DoH bootstrap
$ServerIps = @()
try {
  $ServerIps = @([System.Net.Dns]::GetHostAddresses($ServerHost) | Where-Object { $_.AddressFamily -eq 'InterNetwork' } | ForEach-Object { $_.IPAddressToString } | Select-Object -Unique)
} catch {}
if (-not $ServerIps -or $ServerIps.Count -eq 0) {
  $ServerIps = @("104.21.85.125", "172.67.205.183")
}

$HostsPath = "$env:SystemRoot\System32\drivers\etc\hosts"
try {
  $HostsLines = @()
  if (Test-Path $HostsPath) {
    $HostsLines = @(Get-Content $HostsPath | Where-Object { $_ -notmatch [regex]::Escape($ServerHost) })
  }
  $HostsLines += "$($ServerIps[0]) $ServerHost"
  [System.IO.File]::WriteAllLines($HostsPath, [string[]]$HostsLines, [System.Text.Encoding]::ASCII)
} catch {
  Write-Host "Note: skipped hosts pin ($($_.Exception.Message)); OS DNS 1.1.1.3 will resolve $ServerHost."
}

# Lock Windows OS DNS onto Cloudflare Family DNS (1.1.1.3 / 1.0.0.3) with DoH so OS/bootstrap never breaks,
# while all browsers are locked directly onto No Escape DoH ($DohUrl) above.
$OsDnsIps = @("1.1.1.3", "1.0.0.3")
New-Item -Path "HKLM:\SYSTEM\CurrentControlSet\Services\Dnscache\Parameters" -Force | Out-Null
New-ItemProperty -Path "HKLM:\SYSTEM\CurrentControlSet\Services\Dnscache\Parameters" -Name "EnableAutoDoh" -Value 2 -PropertyType DWord -Force | Out-Null

foreach ($Ip in $OsDnsIps) {
  netsh dns set encryption server=$Ip dohtemplate="https://family.cloudflare-dns.com/dns-query" autoupgrade=yes udpfallback=yes 2>$null | Out-Null
  if ($LASTEXITCODE -ne 0) {
    netsh dns add encryption server=$Ip dohtemplate="https://family.cloudflare-dns.com/dns-query" autoupgrade=yes udpfallback=yes | Out-Null
  }
}

Get-NetAdapter -Physical | Where-Object { $_.Status -eq 'Up' } | ForEach-Object {
  Set-DnsClientServerAddress -InterfaceIndex $_.ifIndex -ServerAddresses $OsDnsIps -ErrorAction SilentlyContinue
  $Guid = $_.InterfaceGuid
  foreach ($Ip in $OsDnsIps) {
    $DohIfPath = "HKLM:\SYSTEM\CurrentControlSet\Services\Dnscache\InterfaceSpecificParameters\$Guid\DohInterfaceSettings\Doh\$Ip"
    New-Item -Path $DohIfPath -Force | Out-Null
    New-ItemProperty -Path $DohIfPath -Name "DohFlags" -Value 1 -PropertyType QWord -Force | Out-Null
  }
}
ipconfig /flushdns | Out-Null

# Force-restart browsers so new Group Policy (DoH + SafeSearch + No Incognito + Vision Shield + URLBlocklist) loads immediately
foreach ($Proc in @("chrome", "msedge", "brave", "firefox")) {
  Stop-Process -Name $Proc -Force -ErrorAction SilentlyContinue
}

# Block direct outbound raw DNS (port 53) and DNS-over-TLS (port 853) so apps cannot dodge No Escape DoH
foreach ($Rule in @(
  @{ Name = "NoEscape-Block-UDP-53"; Proto = "UDP"; Port = 53 },
  @{ Name = "NoEscape-Block-TCP-53"; Proto = "TCP"; Port = 53 },
  @{ Name = "NoEscape-Block-TCP-853"; Proto = "TCP"; Port = 853 }
)) {
  Remove-NetFirewallRule -DisplayName $Rule.Name -ErrorAction SilentlyContinue
  New-NetFirewallRule -DisplayName $Rule.Name -Direction Outbound -Action Block -Protocol $Rule.Proto -RemotePort $Rule.Port | Out-Null
}

Write-Host "Applied No Escape Chrome/Edge/Brave/Firefox policies, global Windows DoH ($DohUrl), and DNS firewall rules."
try {
  $testIp = (Resolve-DnsName "google.com" -Type A -ErrorAction Stop | Select-Object -First 1).IPAddress
  Write-Host "DNS check OK: google.com -> $testIp"
} catch {
  Write-Host "WARNING: Resolve-DnsName google.com failed: $($_.Exception.Message)"
}
Write-Host ""
Write-Host 'Next steps to finish Windows lockdown for $0:'
Write-Host "  1. Create a Standard (non-Admin) Windows user account for daily work."
Write-Host "  2. Lock the separate Administrator account password using scripts/lock-root-key.sh (drand timelock)."
Write-Host "  3. Restart Chrome/Edge/Brave and verify chrome://policy shows ExtensionInstallForcelist + ForceGoogleSafeSearch + IncognitoModeAvailability=1."
