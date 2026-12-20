#Requires -RunAsAdministrator
<#
.SYNOPSIS
  $0 Native Windows Focus Fortress Lockdown (Zero Cold Turkey needed).
  Configures Chrome, Edge, and Brave Group Policy URLBlocklist, SafeSearch, No Incognito,
  force-installs the local on-device ML NSFW Vision Shield extension, disables browser DoH bypasses,
  and blocks raw DNS ports 53/853 so all traffic routes through Focus Fortress DoH.
.EXAMPLE
  .\windows-lockdown.ps1 -FocusHost "focus.yourdomain.com" -ExtensionId "<32-char-crx-id>"
#>
param(
  [Parameter(Mandatory=$true)]
  [string]$FocusHost,
  [string]$ExtensionId = ""
)

$ErrorActionPreference = "Stop"
$DohUrl = "https://$FocusHost/dns-query/windows"
$UpdateUrl = "https://$FocusHost/ext/updates.xml"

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
  # Force browser to use locked OS DoH, lock SafeSearch, disable Incognito
  New-ItemProperty -Path $BrowserPath -Name "DnsOverHttpsMode" -Value "off" -PropertyType String -Force | Out-Null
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

# Lock Firefox onto OS DoH too
New-Item -Path "HKLM:\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHttps" -Force | Out-Null
New-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHttps" -Name "Enabled" -Value 0 -PropertyType DWord -Force | Out-Null
New-ItemProperty -Path "HKLM:\SOFTWARE\Policies\Mozilla\Firefox\DNSOverHttps" -Name "Locked" -Value 1 -PropertyType DWord -Force | Out-Null

# Block direct outbound raw DNS (port 53) and DNS-over-TLS (port 853) so apps cannot dodge Focus Fortress DoH
foreach ($Rule in @(
  @{ Name = "FocusFortress-Block-UDP-53"; Proto = "UDP"; Port = 53 },
  @{ Name = "FocusFortress-Block-TCP-53"; Proto = "TCP"; Port = 53 },
  @{ Name = "FocusFortress-Block-TCP-853"; Proto = "TCP"; Port = 853 }
)) {
  Remove-NetFirewallRule -DisplayName $Rule.Name -ErrorAction SilentlyContinue
  New-NetFirewallRule -DisplayName $Rule.Name -Direction Outbound -Action Block -Protocol $Rule.Proto -RemotePort $Rule.Port | Out-Null
}

Write-Host "Applied Focus Fortress Chrome/Edge/Brave/Firefox policies (Local ML NSFW Shield + SafeSearch + No Incognito + URLBlocklist) and DNS firewall rules."
Write-Host ""
Write-Host "Next steps to finish Windows lockdown for $0:"
Write-Host "  1. Point Windows Encrypted DNS (Settings -> Network -> DNS -> Manual -> HTTPS) to: $DohUrl"
Write-Host "  2. Create a Standard (non-Admin) Windows user account for daily work."
Write-Host "  3. Lock the separate Administrator account password using scripts/lock-root-key.sh (drand timelock)."
Write-Host "  4. Restart Chrome/Edge/Brave and verify chrome://policy shows ExtensionInstallForcelist + ForceGoogleSafeSearch + IncognitoModeAvailability=1."
