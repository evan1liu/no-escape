<script lang="ts">
	import ArchitectureDiagram from '$lib/components/ArchitectureDiagram.svelte';
	import CopyCommand from '$lib/components/CopyCommand.svelte';
	import PhoneShowcase from '$lib/components/PhoneShowcase.svelte';
	import SetupGuide from '$lib/components/SetupGuide.svelte';

	const GITHUB_URL = 'https://github.com/evan1liu/no-escape';
	const DEPLOY_URL =
		'https://deploy.workers.cloudflare.com/?url=https://github.com/evan1liu/no-escape/tree/main/worker';
	const HERO_COMMAND =
		'git clone https://github.com/evan1liu/no-escape && cd no-escape && ./scripts/setup.sh';

	const comparisons = [
		{
			category: 'iOS blockers',
			examples: 'Opal, Freedom, One Sec',
			fail: 'Toggle off or delete in 5 seconds',
			noEscape: 'Supervised MDM · apps vanish natively'
		},
		{
			category: 'Extensions',
			examples: 'LeechBlock, StayFocusd',
			fail: 'Open Incognito or switch browsers',
			noEscape: 'OS-level DoH + forced browser policy'
		},
		{
			category: 'Mac blockers',
			examples: 'Freedom Mac, SelfControl',
			fail: 'Force-quit app or edit /etc/hosts',
			noEscape: 'SIP-locked Santa · unkillable with sudo'
		},
		{
			category: 'Paid SaaS',
			examples: '$40–$99/yr cloud tools',
			fail: 'Recurring fees on third-party servers',
			noEscape: '$0 on your Cloudflare · 423 Locked'
		}
	];

	const mechanisms = [
		{
			icon: '/icons/apple.svg',
			alt: 'Apple',
			raw: false,
			title: 'Apple MDM & Supervised Mode',
			body: 'Hides blocked iOS apps natively with no Remove button.'
		},
		{
			icon: '/icons/cloudflare.svg',
			alt: 'Cloudflare',
			raw: false,
			title: 'Cloudflare Workers & Gateway',
			body: 'Private control plane and unlimited DoH DNS for $0/month.'
		},
		{
			icon: '/icons/santa.png',
			alt: 'North Pole Security Santa',
			raw: true,
			title: 'North Pole Security Santa',
			body: 'SIP-protected macOS extension that blocks apps even against sudo.'
		},
		{
			icon: '/icons/windows.svg',
			alt: 'Windows',
			raw: false,
			title: 'Windows Lockdown',
			body: 'Applies HKLM browser policies and firewall rules with zero wipe.'
		},
		{
			icon: '/icons/no-escape.svg',
			alt: 'No Escape',
			raw: true,
			title: 'Append-Only 423 Locked',
			body: 'Tighten blocks anytime; ending a session early returns HTTP 423.'
		},
		{
			icon: '/icons/drand.svg',
			alt: 'drand Timelock',
			raw: false,
			title: 'drand Quicknet Timelock',
			body: 'Cryptographically seals recovery keys until your target unlock date.'
		}
	];

	const boundaries = [
		{
			title: 'Stage 1 vs. Stage 2',
			detail: 'Test Stage 1 for a week before timelocking a dedicated free Cloudflare account.'
		},
		{
			title: 'iPhone & iPad physical ceiling',
			detail: 'No in-OS off-switch; without Apple Business Manager, the only bypass is a ~45-min USB DFU wipe.'
		},
		{
			title: 'YouTube Shorts & Instagram Reels',
			detail: 'iOS TLS pinning blocks sub-app filtering — hide the native app or use MDM-enforced Safari.'
		},
		{
			title: 'Android support',
			detail: 'Supported via Private DNS (DoH); full OS-level MDM targets Mac, iPhone, iPad, and Windows.'
		}
	];

	function scrollToSetup() {
		document.getElementById('setup')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}
</script>

<header class="top-nav">
	<div class="container nav-inner">
		<a href="#top" class="brand" aria-label="No Escape home">
			<img src="/icons/no-escape.svg" alt="" class="brand-logo" width="24" height="24" />
			<span class="brand-name">No Escape</span>
		</a>
		<nav class="nav-links" aria-label="Primary navigation">
			<a href="#how-it-works">How It Works</a>
			<a href="#setup">Setup</a>
			<a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">GitHub ↗</a>
		</nav>
	</div>
</header>

<main id="top">
	<!-- Hero + Realistic iPhone Showcase -->
	<section class="hero">
		<div class="container hero-grid">
			<div class="hero-copy">
				<div class="hero-badge">
					<img src="/icons/no-escape.svg" alt="" width="20" height="20" />
					<span>$0 · Open Source · Self-Hosted</span>
				</div>
				<h1 class="hero-title">No Escape</h1>
				<p class="hero-summary">
					OS-level focus blocker on your own Cloudflare account for Mac, iPhone, iPad, and Windows.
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
						GitHub ↗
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

			<div class="hero-phone">
				<PhoneShowcase />
			</div>
		</div>
	</section>

	<!-- Comparison Section -->
	<section class="section" aria-labelledby="comparison-heading">
		<div class="container">
			<div class="section-head">
				<h2 id="comparison-heading" class="section-title">Why regular blockers fail</h2>
				<p class="section-sub">Consumer apps ask politely. No Escape locks the OS.</p>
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
							<span class="mobile-label">Regular</span>
							<p><span class="mark-no" aria-hidden="true">×</span> {row.fail}</p>
						</div>
						<div class="cell-no-escape">
							<span class="mobile-label">No Escape</span>
							<p><span class="mark-yes" aria-hidden="true">✓</span> {row.noEscape}</p>
						</div>
					</div>
				{/each}
			</div>
		</div>
	</section>

	<!-- How It Works & Official Tool Stack -->
	<section id="how-it-works" class="section" aria-labelledby="how-heading">
		<div class="container">
			<div class="section-head">
				<h2 id="how-heading" class="section-title">How it works</h2>
				<p class="section-sub">Direct from your devices to your own Cloudflare account.</p>
			</div>

			<div class="diagram-space">
				<ArchitectureDiagram />
			</div>

			<div class="mech-grid">
				{#each mechanisms as item}
					<article class="mech-card">
						<div class={['mech-icon', { raw: item.raw }]}>
							<img src={item.icon} alt={item.alt} />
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
				<h2 id="setup-heading" class="section-title">Self-hosting setup</h2>
				<p class="section-sub">Deploy your Worker, then enroll each device.</p>
			</div>

			<SetupGuide />
		</div>
	</section>

	<!-- Honest Security Boundaries -->
	<section class="section" aria-labelledby="boundaries-heading">
		<div class="container">
			<div class="section-head">
				<h2 id="boundaries-heading" class="section-title">Security boundaries</h2>
				<p class="section-sub">Exact platform ceilings before you enroll.</p>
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
		height: 58px;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 20px;
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: 9px;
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

	.brand-logo {
		display: block;
		border-radius: 6px;
	}

	.nav-links {
		display: flex;
		align-items: center;
		gap: 26px;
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

	/* Hero Split Layout */
	.hero {
		padding: 72px 0 88px;
	}

	.hero-grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		align-items: center;
		gap: 40px;
	}

	.hero-copy {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		min-width: 0;
	}

	.hero-badge {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 6px 12px;
		border-radius: 999px;
		background: var(--surface);
		border: 1px solid var(--hairline);
		color: var(--fg-secondary);
		font-size: 13px;
		font-weight: 500;
		margin-bottom: 20px;
	}

	.hero-badge img {
		display: block;
		border-radius: 4px;
	}

	.hero-title {
		font-size: clamp(42px, 5.8vw, 64px);
		font-weight: 700;
		line-height: 1.04;
		letter-spacing: -0.04em;
		margin-bottom: 16px;
	}

	.hero-summary {
		font-size: clamp(17px, 2vw, 20px);
		line-height: 1.48;
		color: var(--fg-secondary);
		max-width: 44ch;
		margin-bottom: 28px;
	}

	.hero-actions {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 10px;
		margin-bottom: 22px;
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
		padding: 11px 19px;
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
		padding: 10px 17px;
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
		max-width: 100%;
	}

	.hero-phone {
		display: flex;
		justify-content: center;
	}

	/* Shared Sections */
	.section {
		padding: 56px 0;
		scroll-margin-top: 68px;
	}

	.section-head {
		display: flex;
		flex-direction: column;
		gap: 6px;
		margin-bottom: 26px;
	}

	.section-title {
		font-size: clamp(24px, 3.2vw, 32px);
		font-weight: 650;
		line-height: 1.18;
	}

	.section-sub {
		font-size: 15px;
		color: var(--fg-secondary);
		line-height: 1.5;
	}

	/* Scannable Comparison Table */
	.table-surface {
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 16px;
		overflow: hidden;
	}

	.table-head {
		display: grid;
		grid-template-columns: 200px 1fr 1.15fr;
		gap: 20px;
		padding: 13px 22px;
		background: var(--surface-2);
		border-bottom: 1px solid var(--hairline);
		font-size: 12.5px;
		font-weight: 600;
		color: var(--fg-muted);
	}

	.table-row {
		display: grid;
		grid-template-columns: 200px 1fr 1.15fr;
		gap: 20px;
		padding: 16px 22px;
		border-bottom: 1px solid var(--hairline);
		align-items: center;
	}

	.table-row:last-child {
		border-bottom: none;
	}

	.cat-name {
		font-size: 14.5px;
		font-weight: 600;
		color: var(--fg);
	}

	.cat-examples {
		font-size: 12.5px;
		color: var(--fg-muted);
		margin-top: 2px;
	}

	.cell-fail p,
	.cell-no-escape p {
		font-size: 14.5px;
		line-height: 1.45;
		display: flex;
		align-items: baseline;
		gap: 8px;
	}

	.cell-fail p {
		color: var(--fg-secondary);
	}

	.cell-no-escape p {
		color: var(--fg);
		font-weight: 500;
	}

	.mark-no {
		color: var(--locked);
		font-weight: 700;
		flex-shrink: 0;
	}

	.mark-yes {
		color: var(--verified);
		font-weight: 700;
		flex-shrink: 0;
	}

	.mobile-label {
		display: none;
		font-size: 11.5px;
		font-weight: 600;
		color: var(--fg-muted);
		margin-bottom: 3px;
	}

	/* How It Works */
	.diagram-space {
		margin-bottom: 28px;
	}

	.mech-grid {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		gap: 14px;
	}

	.mech-card {
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 14px;
		padding: 20px;
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.mech-icon {
		width: 40px;
		height: 40px;
		border-radius: 10px;
		background: var(--surface-2);
		border: 1px solid var(--hairline);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		margin-bottom: 4px;
		flex-shrink: 0;
	}

	.mech-icon img {
		width: 22px;
		height: 22px;
		display: block;
		object-fit: contain;
	}

	.mech-icon.raw {
		background: transparent;
		border: none;
		padding: 0;
	}

	.mech-icon.raw img {
		width: 44px;
		height: 44px;
		border-radius: 10px;
	}

	.mech-title {
		font-size: 15.5px;
		font-weight: 600;
		color: var(--fg);
	}

	.mech-body {
		font-size: 14px;
		color: var(--fg-secondary);
		line-height: 1.5;
	}

	/* Honest Security Boundaries */
	.boundary-surface {
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 16px;
		overflow: hidden;
	}

	.boundary-row {
		padding: 16px 22px;
		border-bottom: 1px solid var(--hairline);
		display: grid;
		grid-template-columns: 240px minmax(0, 1fr);
		gap: 20px;
		align-items: baseline;
	}

	.boundary-row:last-child {
		border-bottom: none;
	}

	.boundary-title {
		font-size: 14.5px;
		font-weight: 600;
		color: var(--fg);
	}

	.boundary-detail {
		font-size: 14px;
		color: var(--fg-secondary);
		line-height: 1.5;
	}

	/* Footer */
	.site-footer {
		border-top: 1px solid var(--hairline);
		padding: 28px 0 40px;
		margin-top: 16px;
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
		gap: 22px;
	}

	.footer-meta a {
		color: var(--fg-secondary);
	}

	.footer-meta a:hover {
		color: var(--fg);
	}

	/* Responsive */
	@media (max-width: 960px) {
		.hero-grid {
			grid-template-columns: 1fr;
			gap: 36px;
		}

		.hero-copy {
			align-items: center;
			text-align: center;
		}

		.hero-actions {
			justify-content: center;
		}

		.hero-cmd {
			display: flex;
			justify-content: center;
		}

		.mech-grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}

	@media (max-width: 760px) {
		.table-head {
			display: none;
		}

		.table-row {
			grid-template-columns: 1fr;
			gap: 10px;
			padding: 16px 18px;
		}

		.mobile-label {
			display: block;
		}

		.mech-grid {
			grid-template-columns: 1fr;
		}

		.boundary-row {
			grid-template-columns: 1fr;
			gap: 4px;
			padding: 16px 18px;
		}
	}

	@media (max-width: 600px) {
		.nav-inner {
			gap: 8px;
		}

		.brand {
			font-size: 13.5px;
			gap: 7px;
		}

		.nav-links {
			gap: 14px;
		}

		.nav-links a {
			font-size: 12.5px;
		}

		.hero {
			padding: 36px 0 40px;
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
			padding: 44px 0;
		}

		.footer-meta {
			gap: 14px;
		}
	}
</style>
