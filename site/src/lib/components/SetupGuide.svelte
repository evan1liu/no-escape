<script lang="ts">
	import { onMount } from 'svelte';
	import CopyCommand from './CopyCommand.svelte';
	import Icon from './Icon.svelte';

	type PathMode = 'quick' | 'mdm';
	type DeviceTab = 'mac' | 'ios' | 'windows' | 'stage2';

	const VALID_PATHS: PathMode[] = ['quick', 'mdm'];
	const VALID_DEVICES: DeviceTab[] = ['mac', 'ios', 'windows', 'stage2'];

	const DEPLOY_URL =
		'https://deploy.workers.cloudflare.com/?url=https://github.com/evan1liu/no-escape/tree/main/worker';

	let activePath = $state<PathMode>('quick');
	let activeDevice = $state<DeviceTab>('mac');

	function readUrlState() {
		if (typeof window === 'undefined') return;
		const params = new URLSearchParams(window.location.search);
		const p = params.get('path') as PathMode | null;
		const d = params.get('device') as DeviceTab | null;
		if (p && VALID_PATHS.includes(p)) activePath = p;
		if (d && VALID_DEVICES.includes(d)) activeDevice = d;
	}

	function syncUrlState(path: PathMode, device: DeviceTab) {
		if (typeof window === 'undefined') return;
		const url = new URL(window.location.href);
		url.searchParams.set('path', path);
		url.searchParams.set('device', device);
		window.history.replaceState({}, '', url.toString());
	}

	function selectPath(next: PathMode) {
		activePath = next;
		syncUrlState(activePath, activeDevice);
	}

	function selectDevice(next: DeviceTab) {
		activeDevice = next;
		syncUrlState(activePath, activeDevice);
	}

	onMount(() => {
		readUrlState();
		const onPopState = () => readUrlState();
		window.addEventListener('popstate', onPopState);
		return () => window.removeEventListener('popstate', onPopState);
	});
</script>

<div class="setup-stack">
	<!-- Starting Path Selector -->
	<div class="setup-block">
		<div class="block-head">
			<h3 class="block-title">1. Deploy your private Worker</h3>
			<p class="block-desc">
				Runs on your own free Cloudflare account with D1 SQLite, R2, and native mTLS APNs. Zero VPS required.
			</p>
		</div>

		<div class="segmented" role="tablist" aria-label="Deployment path">
			<button
				type="button"
				role="tab"
				aria-selected={activePath === 'quick'}
				class={['seg-btn', { active: activePath === 'quick' }]}
				onclick={() => selectPath('quick')}
			>
				<span class="seg-label">2-Minute Quick Start</span>
				<span class="seg-meta">DNS, Santa, Windows</span>
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={activePath === 'mdm'}
				class={['seg-btn', { active: activePath === 'mdm' }]}
				onclick={() => selectPath('mdm')}
			>
				<span class="seg-label">Full Bulletproof Apple MDM</span>
				<span class="seg-meta">iPhone, iPad, Mac</span>
			</button>
		</div>

		<div class="surface-card" role="tabpanel">
			{#if activePath === 'quick'}
				<div class="panel-header">
					<div>
						<h4 class="panel-title">Start without Apple certificates</h4>
						<p class="panel-lead">
							Deploy your Worker with one click or a single CLI flag to immediately enforce DNS blocking, macOS Santa app blocking, and Windows lockdown. You can add Apple MDM later at any time.
						</p>
					</div>
				</div>

				<div class="quick-actions">
					<a
						href={DEPLOY_URL}
						target="_blank"
						rel="noopener noreferrer"
						class="btn-primary"
					>
						Deploy to Cloudflare ↗
					</a>
					<span class="or-text">or run locally</span>
				</div>

				<CopyCommand
					command="./scripts/setup.sh --quick"
					variant="inset"
					ariaLabel="Copy quick start setup command"
				/>

				<p class="panel-footnote">
					Recommended for <span class="tabular">3+</span> devices: connect Cloudflare Zero Trust Gateway Free in Settings for unlimited daily DoH queries and built-in Adult Themes filtering so raw DNS never crosses Workers Free's <span class="tabular">100,000</span> requests/day cap.
				</p>
			{:else}
				<div class="panel-header">
					<div>
						<h4 class="panel-title">Full Apple MDM with native mTLS APNs</h4>
						<p class="panel-lead">
							Automates D1, R2, your private MDM CA, and the free annual Apple Push Certificate via
							<a href="https://mdmcert.download" target="_blank" rel="noopener noreferrer">mdmcert.download ↗</a>
							and
							<a href="https://identity.apple.com/pushcert/" target="_blank" rel="noopener noreferrer">identity.apple.com/pushcert ↗</a>.
						</p>
					</div>
				</div>

				<div class="cmd-group">
					<div class="cmd-item">
						<span class="cmd-caption">Fresh install</span>
						<CopyCommand
							command="./scripts/setup.sh"
							variant="inset"
							ariaLabel="Copy full MDM setup command"
						/>
					</div>
					<div class="cmd-item">
						<span class="cmd-caption">Upgrade an existing Quick Start deployment</span>
						<CopyCommand
							command="./scripts/setup.sh --add-mdm"
							variant="inset"
							ariaLabel="Copy add MDM upgrade command"
						/>
					</div>
				</div>

				<p class="panel-footnote">
					Back up your generated <code>apns.pem</code>, <code>apns.key</code>, <code>ca.crt</code>, and <code>ca.key</code> offline. Cloudflare Worker secrets and mTLS certificates are write-only and cannot be downloaded back.
				</p>
			{/if}
		</div>
	</div>

	<!-- Platform Enrollment Tabs -->
	<div class="setup-block">
		<div class="block-head">
			<h3 class="block-title">2. Enroll your devices</h3>
			<p class="block-desc">
				Open your deployed dashboard, create reusable Blocklists, and add each device below.
			</p>
		</div>

		<div class="device-tabs" role="tablist" aria-label="Platform enrollment guide">
			<button
				type="button"
				role="tab"
				aria-selected={activeDevice === 'mac'}
				class={['tab-btn', { active: activeDevice === 'mac' }]}
				onclick={() => selectDevice('mac')}
			>
				<Icon name="laptop" size={16} />
				<span>Mac</span>
				<span class="tab-time tabular">~10 min</span>
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={activeDevice === 'ios'}
				class={['tab-btn', { active: activeDevice === 'ios' }]}
				onclick={() => selectDevice('ios')}
			>
				<Icon name="smartphone" size={16} />
				<span>iPhone &amp; iPad</span>
				<span class="tab-time tabular">~45 min</span>
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={activeDevice === 'windows'}
				class={['tab-btn', { active: activeDevice === 'windows' }]}
				onclick={() => selectDevice('windows')}
			>
				<Icon name="monitor" size={16} />
				<span>Windows</span>
				<span class="tab-time tabular">~5 min</span>
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={activeDevice === 'stage2'}
				class={['tab-btn', { active: activeDevice === 'stage2' }]}
				onclick={() => selectDevice('stage2')}
			>
				<Icon name="clock" size={16} />
				<span>Stage 2 Timelock</span>
				<span class="tab-time">Optional</span>
			</button>
		</div>

		<div class="surface-card" role="tabpanel">
			{#if activeDevice === 'mac'}
				<div class="panel-header">
					<h4 class="panel-title">macOS — Zero Wipe (<span class="tabular">~10 min</span>)</h4>
					<p class="panel-lead">
						Locks encrypted DoH DNS, browser policies, and North Pole Security Santa behind macOS System Integrity Protection without erasing your Mac.
					</p>
				</div>

				<ol class="step-list">
					<li class="step-row">
						<span class="step-num tabular">1</span>
						<div class="step-body">
							<p class="step-text">
								Install open-source
								<a href="https://github.com/northpolesec/santa/releases" target="_blank" rel="noopener noreferrer">North Pole Security Santa (.pkg) ↗</a>.
								Optionally inspect exact desktop app identifiers to add to your Blocklist:
							</p>
							<CopyCommand
								command="./scripts/mac-inspect-apps.sh /Applications/Discord.app /Applications/Telegram.app"
								variant="inset"
								ariaLabel="Copy macOS app inspection command"
							/>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">2</span>
						<div class="step-body">
							<p class="step-text">
								Open your No Escape dashboard, go to <strong>Devices</strong>, add a macOS device, and download your signed <code>00-mdm-enroll-&lt;name&gt;.mobileconfig</code> profile.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">3</span>
						<div class="step-body">
							<p class="step-text">
								Double-click the downloaded <code>.mobileconfig</code> file, then open <strong>System Settings</strong>, go to <strong>General</strong> and <strong>Device Management</strong>, and approve installation. Within <span class="tabular">60</span> seconds, your Worker pushes the SIP-protected base profile and browser policies.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">4</span>
						<div class="step-body">
							<p class="step-text">
								Verify enforcement — profile removal must fail under SIP, and <code>santactl status</code> should report your Worker sync endpoint:
							</p>
							<CopyCommand
								command="sudo profiles remove -identifier dev.noescape.macos.base"
								variant="inset"
								ariaLabel="Copy macOS SIP verification command"
							/>
						</div>
					</li>
				</ol>
			{:else if activeDevice === 'ios'}
				<div class="panel-header">
					<h4 class="panel-title">iPhone &amp; iPad — Supervised Mode (<span class="tabular">~45 min</span> one-time)</h4>
					<p class="panel-lead">
						Removes DNS, VPN, clock, and Settings off-switches at the operating-system level and dynamically hides blocked apps during active sessions.
					</p>
				</div>

				<div class="inset-note">
					<span class="note-icon info"><Icon name="info" size={17} /></span>
					<p class="note-text">
						<strong>Why Apple requires a one-time USB setup:</strong> Apple restricts Supervised Mode to physical USB preparation with free Apple Configurator so websites cannot silently install non-removable locks on someone else's phone. Your data is restored right back from your backup.
					</p>
				</div>

				<ol class="step-list">
					<li class="step-row">
						<span class="step-num tabular">1</span>
						<div class="step-body">
							<p class="step-text">
								Back up your iPhone or iPad via <strong>Finder</strong> (encrypted local backup) or <strong>iCloud</strong> before starting.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">2</span>
						<div class="step-body">
							<p class="step-text">
								In your No Escape dashboard, go to <strong>Devices</strong>, add an iOS / iPadOS device, and download <code>00-mdm-enroll-&lt;name&gt;.mobileconfig</code>.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">3</span>
						<div class="step-body">
							<p class="step-text">
								Connect your device via USB and open free <strong>Apple Configurator</strong> (Mac App Store). Click <strong>Prepare</strong> and choose <strong>Manual Configuration</strong>. Check <strong>Supervise devices</strong> and uncheck <strong>Allow devices to pair with other computers</strong>.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">4</span>
						<div class="step-body">
							<p class="step-text">
								Install your downloaded <code>.mobileconfig</code> during supervision (or immediately after setup completes), then restore your Finder or iCloud backup.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">5</span>
						<div class="step-body">
							<p class="step-text">
								Verify in Settings under <strong>VPN &amp; Device Management</strong> that the profile shows <code>Cannot Be Removed</code> and Encrypted DNS enforces <code>ProhibitDisablement</code> across Wi-Fi and cellular.
							</p>
						</div>
					</li>
				</ol>
			{:else if activeDevice === 'windows'}
				<div class="panel-header">
					<h4 class="panel-title">Windows — Zero Wipe (<span class="tabular">~5 min</span>)</h4>
					<p class="panel-lead">
						Applies machine-wide <code>HKLM</code> browser policies and Windows Firewall rules without erasing Windows.
					</p>
				</div>

				<ol class="step-list">
					<li class="step-row">
						<span class="step-num tabular">1</span>
						<div class="step-body">
							<p class="step-text">
								In your No Escape dashboard, open <strong>Devices</strong>, select Windows, and download your pre-filled PowerShell script — or run <code>scripts/windows-lockdown.ps1</code> directly as Administrator:
							</p>
							<CopyCommand
								command={'.\\scripts\\windows-lockdown.ps1 -FocusHost "no-escape.<your-subdomain>.workers.dev"'}
								variant="inset"
								ariaLabel="Copy Windows lockdown PowerShell command"
							/>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">2</span>
						<div class="step-body">
							<p class="step-text">
								Point Windows Encrypted DNS (DoH) to your Cloudflare Zero Trust Gateway DoH URL (recommended for unlimited queries) or <code>https://no-escape.&lt;your-subdomain&gt;.workers.dev/dns-query/windows</code>.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">3</span>
						<div class="step-body">
							<p class="step-text">
								Optional hardening: use a Standard (non-Administrator) Windows account for daily work so <code>HKLM</code> browser policies and firewall rules cannot be modified without the separate Admin password.
							</p>
						</div>
					</li>
				</ol>
			{:else}
				<div class="panel-header">
					<h4 class="panel-title">Stage 2: <code>drand</code> Quicknet Timelock (Optional)</h4>
					<p class="panel-lead">
						Only enter Stage 2 after running Stage 1 cleanly for at least one week. Once sealed, nobody — including you — can decrypt recovery keys until the target round arrives.
					</p>
				</div>

				<div class="inset-note">
					<span class="note-icon locked"><Icon name="alert" size={17} /></span>
					<p class="note-text">
						<strong>Use a separate free Cloudflare account:</strong> Never timelock recovery codes for your personal developer Cloudflare account. Run No Escape on a dedicated free Cloudflare account solely for blocking.
					</p>
				</div>

				<ol class="step-list">
					<li class="step-row">
						<span class="step-num tabular">1</span>
						<div class="step-body">
							<p class="step-text">
								Enable <code>append_only_mode</code> in No Escape <strong>Settings</strong> to block loosening or disabling rules via API.
							</p>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">2</span>
						<div class="step-body">
							<p class="step-text">
								Seal your dedicated Cloudflare recovery codes, Mac Admin password, and Apple Configurator supervision <code>.p12</code> to a future <code>drand</code> Quicknet round:
							</p>
							<CopyCommand
								command="./scripts/lock-root-key.sh 30d ./timelock-bundle"
								variant="inset"
								ariaLabel="Copy drand timelock encryption command"
							/>
						</div>
					</li>
					<li class="step-row">
						<span class="step-num tabular">3</span>
						<div class="step-body">
							<p class="step-text">
								Back up the resulting <code>.tlock.age</code> ciphertext to multiple cloud drives and securely shred the plaintext files.
							</p>
						</div>
					</li>
				</ol>
			{/if}
		</div>
	</div>
</div>

<style>
	.setup-stack {
		display: flex;
		flex-direction: column;
		gap: 44px;
	}

	.setup-block {
		display: flex;
		flex-direction: column;
		gap: 18px;
	}

	.block-head {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.block-title {
		font-size: 20px;
		font-weight: 600;
		letter-spacing: -0.02em;
	}

	.block-desc {
		color: var(--fg-secondary);
		font-size: 15px;
		max-width: 68ch;
		text-wrap: balance;
	}

	.segmented {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 4px;
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 12px;
		padding: 4px;
	}

	.seg-btn {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 2px;
		padding: 12px 16px;
		border: none;
		border-radius: 8px;
		background: transparent;
		color: var(--fg-secondary);
		text-align: left;
		cursor: pointer;
		transition: background 140ms ease, color 140ms ease;
	}

	.seg-btn:hover {
		color: var(--fg);
		background: rgba(255, 255, 255, 0.03);
	}

	.seg-btn.active {
		background: var(--surface-3);
		color: var(--fg);
	}

	.seg-label {
		font-size: 14.5px;
		font-weight: 600;
		color: inherit;
	}

	.seg-meta {
		font-size: 13px;
		color: var(--fg-muted);
	}

	.seg-btn.active .seg-meta {
		color: var(--fg-secondary);
	}

	.device-tabs {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 4px;
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 12px;
		padding: 4px;
	}

	.tab-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 8px;
		padding: 11px 12px;
		border: none;
		border-radius: 8px;
		background: transparent;
		color: var(--fg-secondary);
		font-size: 14px;
		font-weight: 500;
		cursor: pointer;
		transition: background 140ms ease, color 140ms ease;
		white-space: nowrap;
	}

	.tab-btn:hover {
		color: var(--fg);
		background: rgba(255, 255, 255, 0.03);
	}

	.tab-btn.active {
		background: var(--surface-3);
		color: var(--fg);
	}

	.tab-time {
		font-size: 12px;
		color: var(--fg-muted);
	}

	.tab-btn.active .tab-time {
		color: var(--accent);
	}

	.surface-card {
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 16px;
		padding: 28px;
		display: flex;
		flex-direction: column;
		gap: 20px;
	}

	.panel-header {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.panel-title {
		font-size: 17px;
		font-weight: 600;
		color: var(--fg);
	}

	.panel-lead {
		font-size: 14.5px;
		color: var(--fg-secondary);
		max-width: 72ch;
		line-height: 1.6;
	}

	.quick-actions {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 14px;
	}

	.btn-primary {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		background: var(--accent);
		color: var(--accent-ink);
		font-size: 14px;
		font-weight: 600;
		padding: 10px 18px;
		border: none;
		border-radius: 9px;
		cursor: pointer;
		transition: background 140ms ease;
	}

	.btn-primary:hover {
		background: var(--accent-hover);
		color: var(--accent-ink);
	}

	.or-text {
		font-size: 13.5px;
		color: var(--fg-muted);
	}

	.cmd-group {
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.cmd-item {
		display: flex;
		flex-direction: column;
		gap: 6px;
	}

	.cmd-caption {
		font-size: 13px;
		font-weight: 500;
		color: var(--fg-secondary);
	}

	.panel-footnote {
		font-size: 13.5px;
		color: var(--fg-muted);
		line-height: 1.6;
		max-width: 74ch;
	}

	.inset-note {
		display: flex;
		align-items: flex-start;
		gap: 12px;
		background: var(--surface-2);
		border: none;
		border-radius: 10px;
		padding: 14px 16px;
	}

	.note-icon {
		display: inline-flex;
		margin-top: 2px;
		flex-shrink: 0;
	}

	.note-icon.info {
		color: var(--accent);
	}

	.note-icon.locked {
		color: var(--locked);
	}

	.note-text {
		font-size: 14px;
		color: var(--fg-secondary);
		line-height: 1.55;
	}

	.note-text strong {
		color: var(--fg);
		font-weight: 600;
	}

	.step-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 18px;
	}

	.step-row {
		display: grid;
		grid-template-columns: 28px minmax(0, 1fr);
		gap: 14px;
		align-items: start;
	}

	.step-num {
		width: 28px;
		height: 28px;
		border-radius: 50%;
		background: var(--surface-2);
		color: var(--fg);
		font-size: 13px;
		font-weight: 600;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		margin-top: 1px;
	}

	.step-body {
		display: flex;
		flex-direction: column;
		gap: 10px;
		min-width: 0;
	}

	.step-text {
		font-size: 14.5px;
		color: var(--fg-secondary);
		line-height: 1.6;
	}

	.step-text strong {
		color: var(--fg);
		font-weight: 600;
	}

	@media (max-width: 820px) {
		.device-tabs {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 600px) {
		.segmented {
			grid-template-columns: 1fr;
		}

		.surface-card {
			padding: 20px;
		}

		.tab-btn {
			padding: 10px 8px;
			font-size: 13px;
			gap: 6px;
		}

		.tab-time {
			display: none;
		}
	}
</style>
