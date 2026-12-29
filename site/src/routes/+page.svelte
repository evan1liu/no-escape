<script lang="ts">
	import ArchitectureDiagram from '$lib/components/ArchitectureDiagram.svelte';
	import CopyCommand from '$lib/components/CopyCommand.svelte';
	import Icon, { type IconName } from '$lib/components/Icon.svelte';
	import SetupGuide from '$lib/components/SetupGuide.svelte';

	const GITHUB_URL = 'https://github.com/evan1liu/no-escape';
	const DEPLOY_URL =
		'https://deploy.workers.cloudflare.com/?url=https://github.com/evan1liu/no-escape/tree/main/worker';
	const HERO_COMMAND =
		'git clone https://github.com/evan1liu/no-escape && cd no-escape && ./scripts/setup.sh';

	const comparisons = [
		{
			category: 'iOS App Store blockers',
			examples: 'Opal, Freedom iOS, One Sec',
			fail: 'Rely on Screen Time or a user-level VPN — toggle off in Settings or delete the app in 5 seconds.',
			noEscape:
				'Supervised Apple MDM sets ProhibitDisablement=true on encrypted DNS, hides blocked apps natively via blockedAppBundleIDs, blocks VPN creation, locks automatic time, and disables Settings erase.'
		},
		{
			category: 'Browser extensions',
			examples: 'LeechBlock, StayFocusd',
			fail: 'Bypassed in seconds by opening Incognito, disabling the extension, or switching browsers.',
			noEscape:
				'OS-level DoH DNS covers every browser and app, paired with MDM browser policies that force-install extensions, disable Incognito, and turn off browser-internal DoH.'
		},
		{
			category: 'Mac blockers',
			examples: 'Freedom Mac, SelfControl',
			fail: 'Force-quit the menu bar app, kill the background daemon, or revert /etc/hosts.',
			noEscape:
				'North Pole Security Santa runs on Apple EndpointSecurity as a SIP-protected Non-Removable System Extension that blocks desktop apps by SIGNINGID and cannot be unloaded even with sudo.'
		},
		{
			category: 'Paid SaaS blockers',
			examples: 'Freedom, Cold Turkey',
			fail: 'Charge $40–$99/yr on a third-party server, omit iOS enforcement, or let you log into a cloud panel to undo blocks.',
			noEscape:
				'$0 self-hosted Cloudflare Worker on your own account with append-only 423 Locked sessions and optional drand Quicknet timelock encryption for recovery keys.'
		}
	];

	const mechanisms: { icon: IconName; title: string; body: string }[] = [
		{
			icon: 'apple',
			title: 'Apple MDM and Supervised Mode',
			body: 'Installs signed system profiles with no Remove button on macOS and Supervised iPhone or iPad, dynamically hiding blocked iOS apps while preserving logins.'
		},
		{
			icon: 'cloud',
			title: 'Cloudflare Workers and Gateway',
			body: 'Runs your entire control plane, D1 SQLite database, R2 assets, and native mTLS APNs on a $0 free Cloudflare account with zero VPS or tunnel, syncing to Cloudflare Gateway Free for unlimited daily DoH DNS.'
		},
		{
			icon: 'terminal',
			title: 'North Pole Security Santa and SIP',
			body: 'Syncs every 60 seconds with open-source Santa on macOS to block distracting desktop apps by SIGNINGID, locked by MDM NonRemovableSystemExtensions so even sudo cannot kill it.'
		},
		{
			icon: 'monitor',
			title: 'Windows Lockdown and Local ML',
			body: 'Applies HKLM browser policies and Windows Firewall rules via PowerShell, plus an optional self-hosted TFJS WASM vision shield that runs on-device with zero KB uploaded.'
		},
		{
			icon: 'lock',
			title: 'Append-Only 423 Locked',
			body: 'Add new domains or apps to a running blocklist immediately, while stopping an active locked session early or loosening its targets returns HTTP 423 Locked until the timer ends.'
		},
		{
			icon: 'clock',
			title: 'drand Quicknet Timelock',
			body: 'Encrypts your recovery codes, admin password, and supervision certificate to a future drand round so early decryption is mathematically impossible.'
		}
	];

	const boundaries = [
		{
			title: 'Stage 1 vs. Stage 2',
			detail:
				'Start in Stage 1 for at least a week: active locked sessions cannot be stopped early in the UI, while you still retain emergency access to your Cloudflare account and Mac Admin password. Only move to Stage 2 timelocking on a separate dedicated Cloudflare account once your schedules are verified.'
		},
		{
			title: 'Personal iPhone and iPad physical ceiling',
			detail:
				'Supervised Mode via free Apple Configurator removes every in-OS off-switch (DNS, VPN creation, manual clock changes, and Settings erase). Without an LLC and Apple Business Manager, the remaining physical ceiling is a ~45-minute USB DFU factory wipe.'
		},
		{
			title: 'Native iOS YouTube and Instagram TLS pinning',
			detail:
				'iOS sandboxing and TLS certificate pinning prevent filtering only Shorts or only Reels inside the official native apps. Either hide the native apps during focus sessions or remove them and browse in iOS Safari with an MDM-forced Safari Web Extension.'
		},
		{
			title: 'Android support scope',
			detail:
				'Full OS-level MDM enforcement currently targets macOS, iPhone, iPad, and Windows. Android is currently supported via Private DNS (DoH) pointed at your Cloudflare Gateway or Worker endpoint.'
		}
	];

	function scrollToSetup() {
		document.getElementById('setup')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}
</script>

<header class="top-nav">
	<div class="container nav-inner">
		<a href="#top" class="brand" aria-label="No Escape home">
			<span class="brand-icon"><Icon name="shield" size={18} strokeWidth={1.8} /></span>
			<span class="brand-name">No Escape</span>
		</a>
		<nav class="nav-links" aria-label="Primary navigation">
			<a href="#how-it-works">How It Works</a>
			<a href="#setup">Setup Guide</a>
			<a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">GitHub ↗</a>
		</nav>
	</div>
</header>

<main id="top">
	<!-- Hero Section -->
	<section class="hero">
		<div class="container hero-inner">
			<div class="hero-mark" aria-hidden="true">
				<Icon name="shield" size={26} strokeWidth={1.7} />
			</div>
			<h1 class="hero-title">No Escape</h1>
			<p class="hero-summary">
				<span class="tabular">$0</span> open-source OS-level focus blocker running privately on your own free Cloudflare account across Mac, iPhone, iPad, and Windows.
			</p>

			<div class="hero-actions">
				<a
					href={DEPLOY_URL}
					target="_blank"
					rel="noopener noreferrer"
					class="btn-primary"
				>
					Deploy to Cloudflare ↗
				</a>
				<button type="button" class="btn-secondary" onclick={scrollToSetup}>
					1-Command Setup
				</button>
				<a
					href={GITHUB_URL}
					target="_blank"
					rel="noopener noreferrer"
					class="btn-secondary"
				>
					View on GitHub ↗
				</a>
			</div>

			<div class="hero-cmd">
				<CopyCommand
					command={HERO_COMMAND}
					variant="hero"
					ariaLabel="Copy clone and setup command"
				/>
			</div>
		</div>
	</section>

	<!-- Comparison Section -->
	<section class="section" aria-labelledby="comparison-heading">
		<div class="container">
			<div class="section-head">
				<h2 id="comparison-heading" class="section-title">
					Why regular focus apps fail
				</h2>
				<p class="section-sub">
					Consumer blockers ask the OS politely. No Escape uses the same enterprise management primitives companies use to lock down fleets — self-hosted on your own Cloudflare account.
				</p>
			</div>

			<div class="table-surface">
				<div class="table-head" aria-hidden="true">
					<span>Category</span>
					<span>Regular blockers</span>
					<span>No Escape</span>
				</div>
				{#each comparisons as row}
					<div class="table-row">
						<div class="cell-cat">
							<div class="cat-name">{row.category}</div>
							<div class="cat-examples">{row.examples}</div>
						</div>
						<div class="cell-fail">
							<span class="mobile-label">Regular blockers</span>
							<p>{row.fail}</p>
						</div>
						<div class="cell-no-escape">
							<span class="mobile-label">No Escape</span>
							<p>{row.noEscape}</p>
						</div>
					</div>
				{/each}
			</div>
		</div>
	</section>

	<!-- How It Works Section -->
	<section id="how-it-works" class="section" aria-labelledby="how-heading">
		<div class="container">
			<div class="section-head">
				<h2 id="how-heading" class="section-title">How it works</h2>
				<p class="section-sub">
					Your devices talk only to your own Cloudflare Worker and Cloudflare Gateway. No third-party server ever sees your DNS queries, device tokens, or schedules.
				</p>
			</div>

			<div class="diagram-space">
				<ArchitectureDiagram />
			</div>

			<div class="mech-grid">
				{#each mechanisms as item}
					<article class="mech-card">
						<div class="mech-icon" aria-hidden="true">
							<Icon name={item.icon} size={20} />
						</div>
						<h3 class="mech-title">{item.title}</h3>
						<p class="mech-body">{item.body}</p>
					</article>
				{/each}
			</div>
		</div>
	</section>

	<!-- Interactive Setup Guide -->
	<section id="setup" class="section" aria-labelledby="setup-heading">
		<div class="container">
			<div class="section-head">
				<h2 id="setup-heading" class="section-title">Self-hosting setup guide</h2>
				<p class="section-sub">
					Choose a starting path and follow the enrollment steps for each device. Active tabs are saved in the URL so you can bookmark or share any step directly.
				</p>
			</div>

			<SetupGuide />
		</div>
	</section>

	<!-- Honest Security Boundaries -->
	<section class="section" aria-labelledby="boundaries-heading">
		<div class="container">
			<div class="section-head">
				<h2 id="boundaries-heading" class="section-title">Honest security boundaries</h2>
				<p class="section-sub">
					Exact trade-offs and platform ceilings before you enroll your devices.
				</p>
			</div>

			<div class="boundary-surface">
				{#each boundaries as item}
					<div class="boundary-row">
						<h3 class="boundary-title">{item.title}</h3>
						<p class="boundary-detail">{item.detail}</p>
					</div>
				{/each}
			</div>
		</div>
	</section>
</main>

<footer class="site-footer">
	<div class="container footer-inner">
		<span class="footer-brand">No Escape</span>
		<div class="footer-meta">
			<span>MIT License</span>
			<a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">GitHub ↗</a>
			<span class="tabular">$0 Self-Hosted on Cloudflare</span>
		</div>
	</div>
</footer>

<style>
	/* Top Navigation */
	.top-nav {
		position: sticky;
		top: 0;
		z-index: 20;
		background: rgba(7, 9, 14, 0.88);
		backdrop-filter: blur(12px);
		border-bottom: 1px solid var(--hairline);
	}

	.nav-inner {
		height: 60px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 20px;
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		color: var(--fg);
		font-weight: 600;
		font-size: 15px;
		letter-spacing: -0.015em;
		white-space: nowrap;
		flex-shrink: 0;
	}

	.brand:hover {
		color: var(--fg);
	}

	.brand-icon {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		color: var(--accent);
	}

	.nav-links {
		display: flex;
		align-items: center;
		gap: 28px;
		flex-shrink: 0;
	}

	.nav-links a {
		color: var(--fg-secondary);
		font-size: 14px;
		font-weight: 500;
		white-space: nowrap;
		transition: color 140ms ease;
	}

	.nav-links a:hover {
		color: var(--fg);
	}

	/* Hero */
	.hero {
		padding: 96px 0 72px;
	}

	.hero-inner {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
	}

	.hero-mark {
		width: 52px;
		height: 52px;
		border-radius: 14px;
		background: var(--surface);
		border: 1px solid var(--hairline);
		color: var(--accent);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		margin-bottom: 24px;
	}

	.hero-title {
		font-size: clamp(38px, 6vw, 58px);
		font-weight: 700;
		line-height: 1.08;
		letter-spacing: -0.035em;
		margin-bottom: 18px;
	}

	.hero-summary {
		font-size: clamp(16px, 2.2vw, 19px);
		line-height: 1.55;
		color: var(--fg-secondary);
		max-width: 60ch;
		text-wrap: balance;
		margin-bottom: 32px;
	}

	.hero-actions {
		display: flex;
		align-items: center;
		justify-content: center;
		flex-wrap: wrap;
		gap: 12px;
		margin-bottom: 28px;
	}

	.btn-primary {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		background: var(--accent);
		color: var(--accent-ink);
		font-size: 14.5px;
		font-weight: 600;
		padding: 11px 20px;
		border: none;
		border-radius: 10px;
		cursor: pointer;
		transition: background 140ms ease;
	}

	.btn-primary:hover {
		background: var(--accent-hover);
		color: var(--accent-ink);
	}

	.btn-secondary {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: 6px;
		background: var(--surface);
		color: var(--fg);
		font-size: 14.5px;
		font-weight: 500;
		padding: 10px 18px;
		border: 1px solid var(--hairline);
		border-radius: 10px;
		cursor: pointer;
		transition: background 140ms ease, border-color 140ms ease;
	}

	.btn-secondary:hover {
		background: var(--surface-2);
		border-color: var(--hairline-hover);
		color: var(--fg);
	}

	.hero-cmd {
		width: 100%;
		display: flex;
		justify-content: center;
	}

	/* Shared Sections */
	.section {
		padding: 72px 0;
		scroll-margin-top: 72px;
	}

	.section-head {
		display: flex;
		flex-direction: column;
		gap: 10px;
		margin-bottom: 32px;
	}

	.section-title {
		font-size: clamp(26px, 3.6vw, 34px);
		font-weight: 650;
		line-height: 1.18;
	}

	.section-sub {
		font-size: 15.5px;
		color: var(--fg-secondary);
		max-width: 66ch;
		text-wrap: balance;
		line-height: 1.6;
	}

	/* Comparison Table */
	.table-surface {
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 16px;
		overflow: hidden;
	}

	.table-head {
		display: grid;
		grid-template-columns: 220px 1fr 1.25fr;
		gap: 24px;
		padding: 14px 24px;
		background: var(--surface-2);
		border-bottom: 1px solid var(--hairline);
		font-size: 13px;
		font-weight: 600;
		color: var(--fg-secondary);
	}

	.table-row {
		display: grid;
		grid-template-columns: 220px 1fr 1.25fr;
		gap: 24px;
		padding: 22px 24px;
		border-bottom: 1px solid var(--hairline);
		align-items: start;
	}

	.table-row:last-child {
		border-bottom: none;
	}

	.cat-name {
		font-size: 15px;
		font-weight: 600;
		color: var(--fg);
		margin-bottom: 4px;
	}

	.cat-examples {
		font-size: 13px;
		color: var(--fg-muted);
	}

	.cell-fail p {
		font-size: 14px;
		color: var(--fg-secondary);
		line-height: 1.6;
	}

	.cell-no-escape p {
		font-size: 14px;
		color: var(--fg);
		line-height: 1.6;
	}

	.mobile-label {
		display: none;
		font-size: 12px;
		font-weight: 600;
		color: var(--fg-muted);
		margin-bottom: 4px;
	}

	/* How It Works */
	.diagram-space {
		margin-bottom: 36px;
	}

	.mech-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 16px;
	}

	.mech-card {
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 14px;
		padding: 24px;
		display: flex;
		flex-direction: column;
		gap: 10px;
	}

	.mech-icon {
		color: var(--accent);
		display: inline-flex;
		align-items: center;
		margin-bottom: 2px;
	}

	.mech-title {
		font-size: 16.5px;
		font-weight: 600;
		color: var(--fg);
	}

	.mech-body {
		font-size: 14.5px;
		color: var(--fg-secondary);
		line-height: 1.6;
	}

	/* Honest Security Boundaries */
	.boundary-surface {
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 16px;
		overflow: hidden;
	}

	.boundary-row {
		padding: 22px 26px;
		border-bottom: 1px solid var(--hairline);
		display: grid;
		grid-template-columns: 280px minmax(0, 1fr);
		gap: 24px;
		align-items: start;
	}

	.boundary-row:last-child {
		border-bottom: none;
	}

	.boundary-title {
		font-size: 15px;
		font-weight: 600;
		color: var(--fg);
		line-height: 1.45;
	}

	.boundary-detail {
		font-size: 14.5px;
		color: var(--fg-secondary);
		line-height: 1.6;
	}

	/* Footer */
	.site-footer {
		border-top: 1px solid var(--hairline);
		padding: 32px 0 44px;
		margin-top: 24px;
	}

	.footer-inner {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 16px;
		font-size: 13.5px;
		color: var(--fg-muted);
	}

	.footer-brand {
		font-weight: 600;
		color: var(--fg-secondary);
	}

	.footer-meta {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 24px;
	}

	.footer-meta a {
		color: var(--fg-secondary);
	}

	.footer-meta a:hover {
		color: var(--fg);
	}

	/* Responsive */
	@media (max-width: 820px) {
		.table-head {
			display: none;
		}

		.table-row {
			grid-template-columns: 1fr;
			gap: 14px;
			padding: 20px;
		}

		.mobile-label {
			display: block;
		}

		.mech-grid {
			grid-template-columns: 1fr;
		}

		.boundary-row {
			grid-template-columns: 1fr;
			gap: 8px;
			padding: 20px;
		}
	}

	@media (max-width: 600px) {
		.nav-inner {
			gap: 8px;
		}

		.brand {
			font-size: 13px;
			gap: 6px;
		}

		.nav-links {
			gap: 10px;
		}

		.nav-links a {
			font-size: 12px;
		}

		.hero {
			padding: 64px 0 48px;
		}

		.hero-actions {
			width: 100%;
			flex-direction: column;
		}

		.hero-actions .btn-primary,
		.hero-actions .btn-secondary {
			width: 100%;
		}

		.section {
			padding: 52px 0;
		}

		.footer-meta {
			gap: 16px;
		}
	}
</style>
