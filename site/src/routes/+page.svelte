<script lang="ts">
	import { onMount } from 'svelte';
	import ArchitectureDiagram from '$lib/components/ArchitectureDiagram.svelte';
	import BrandMark from '$lib/components/BrandMark.svelte';
	import CopyCommand from '$lib/components/CopyCommand.svelte';
	import PhoneHomeSlide from '$lib/components/PhoneHomeSlide.svelte';
	import PhoneSettingsSlide from '$lib/components/PhoneSettingsSlide.svelte';
	import SantaMacSlide from '$lib/components/SantaMacSlide.svelte';
	import SetupGuide from '$lib/components/SetupGuide.svelte';
	import SlideNav, { type SlideItem } from '$lib/components/SlideNav.svelte';

	const GITHUB_URL = 'https://github.com/evan1liu/no-escape';
	const DEPLOY_URL =
		'https://deploy.workers.cloudflare.com/?url=https://github.com/evan1liu/no-escape/tree/main/worker';
	const HERO_COMMAND =
		'git clone https://github.com/evan1liu/no-escape && cd no-escape && ./scripts/setup.sh';

	const SLIDES: SlideItem[] = [
		{ id: 'hero', label: 'Overview' },
		{ id: 'apps', label: 'iPhone' },
		{ id: 'settings', label: 'Settings' },
		{ id: 'mac', label: 'Mac' },
		{ id: 'cloud', label: 'Cloud' },
		{ id: 'compare', label: 'Compare' },
		{ id: 'setup', label: 'Setup' }
	];

	const comparisons = [
		{
			surface: 'iPhone & iPad',
			consumer: 'Toggle off or delete in 5s',
			noEscape: 'Apps vanish · no Remove button'
		},
		{
			surface: 'Android',
			consumer: 'Revoke Accessibility or force-stop',
			noEscape: 'Device Owner DPC · apps hidden · locked'
		},
		{
			surface: 'Browsers',
			consumer: 'Open Incognito or switch',
			noEscape: 'OS-level DoH + forced policy'
		},
		{
			surface: 'macOS',
			consumer: 'Force-quit or edit hosts',
			noEscape: 'SIP-locked Santa · survives sudo'
		},
		{
			surface: 'Backend',
			consumer: 'Recurring fee · 3rd-party cloud',
			noEscape: '$0 on your Cloudflare · 423 Locked'
		}
	];

	const boundaries = [
		{
			title: 'Stage 1 first',
			detail: 'Test Stage 1 for a week before timelocking a dedicated free Cloudflare account.'
		},
		{
			title: 'iOS USB ceiling',
			detail: 'No in-OS off-switch; without ABM, the only bypass is a ~45-min USB DFU wipe.'
		},
		{
			title: 'Shorts & Reels',
			detail: 'iOS TLS pinning blocks sub-app filtering — hide the app or use MDM Safari.'
		},
		{
			title: 'Android',
			detail: 'Zero-wipe ADB Device Owner needs accounts briefly removed once (or 6-tap QR reset); Private DNS fallback needs no ADB.'
		}
	];

	let rootEl = $state<HTMLElement | null>(null);
	let heroEl = $state<HTMLElement | null>(null);
	let activeId = $state('hero');
	let scrollProgress = $state(0);
	let heroProgress = $state(0);
	let cueOpacity = $state(1);
	let reduceMotion = $state(false);

	function scrollToSlide(id: string) {
		document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}

	onMount(() => {
		const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
		reduceMotion = mq.matches;
		const onMotionChange = () => {
			reduceMotion = mq.matches;
			if (reduceMotion && rootEl) {
				heroProgress = 0;
				cueOpacity = 1;
				for (const el of rootEl.querySelectorAll<HTMLElement>('[data-reveal]')) {
					el.classList.remove('reveal-pending');
					el.classList.add('revealed');
				}
			}
		};
		mq.addEventListener('change', onMotionChange);

		let revealObserver: IntersectionObserver | null = null;
		const revealEls = rootEl
			? Array.from(rootEl.querySelectorAll<HTMLElement>('[data-reveal]'))
			: [];

		const revealVisible = () => {
			const cutoff = window.innerHeight * 0.96;
			for (const el of revealEls) {
				if (el.classList.contains('revealed')) continue;
				const rect = el.getBoundingClientRect();
				if (rect.top < cutoff && rect.bottom > 0) {
					el.classList.remove('reveal-pending');
					el.classList.add('revealed');
					revealObserver?.unobserve(el);
				}
			}
		};

		if (!reduceMotion && revealEls.length > 0) {
			const fold = window.innerHeight * 0.92;
			const pending: HTMLElement[] = [];
			for (const el of revealEls) {
				if (el.getBoundingClientRect().top >= fold) {
					el.classList.add('reveal-pending');
					pending.push(el);
				}
			}
			if (pending.length > 0 && 'IntersectionObserver' in window) {
				revealObserver = new IntersectionObserver(
					(entries) => {
						for (const entry of entries) {
							if (entry.isIntersecting) {
								const target = entry.target as HTMLElement;
								target.classList.remove('reveal-pending');
								target.classList.add('revealed');
								revealObserver?.unobserve(target);
							}
						}
					},
					{ threshold: 0.06, rootMargin: '0px 0px -4% 0px' }
				);
				for (const el of pending) revealObserver.observe(el);
			}
		}

		const slideEls = SLIDES.map((s) => document.getElementById(s.id)).filter(
			(el): el is HTMLElement => el !== null
		);

		const syncScroll = () => {
			const y = window.scrollY;
			const maxScroll = Math.max(
				document.documentElement.scrollHeight - window.innerHeight,
				1
			);
			scrollProgress = Math.min(1, Math.max(0, y / maxScroll));
			cueOpacity = Math.max(0, 1 - y / 150);

			if (!reduceMotion && heroEl) {
				const h = Math.max(heroEl.offsetHeight || window.innerHeight, 1);
				heroProgress = Math.min(1, Math.max(0, y / (h * 0.85)));
			} else {
				heroProgress = 0;
			}

			// Track active slide based on viewport midpoint
			const probe = y + window.innerHeight * 0.42;
			let current = SLIDES[0].id;
			for (const el of slideEls) {
				if (el.offsetTop <= probe) {
					current = el.id;
				}
			}
			activeId = current;
			revealVisible();
		};

		syncScroll();
		window.addEventListener('scroll', syncScroll, { passive: true });
		window.addEventListener('resize', syncScroll, { passive: true });

		return () => {
			mq.removeEventListener('change', onMotionChange);
			revealObserver?.disconnect();
			window.removeEventListener('scroll', syncScroll);
			window.removeEventListener('resize', syncScroll);
		};
	});

	const heroScale = $derived(reduceMotion ? 1 : 1 - heroProgress * 0.045);
	const heroOpacity = $derived(reduceMotion ? 1 : Math.max(0.25, 1 - heroProgress * 0.72));
	const heroShiftPx = $derived(reduceMotion ? 0 : Math.round(-heroProgress * 22));
</script>

<SlideNav
	slides={SLIDES}
	{activeId}
	progress={scrollProgress}
	githubUrl={GITHUB_URL}
	deployUrl={DEPLOY_URL}
	onSelect={scrollToSlide}
/>

<main bind:this={rootEl}>
	<!-- Slide 1: Hero -->
	<section id="hero" class="slide hero-slide" bind:this={heroEl}>
		<div
			class="slide-shell hero-inner"
			style="transform: translate3d(0, {heroShiftPx}px, 0) scale({heroScale}); opacity: {heroOpacity};"
		>
			<p class="hero-eyebrow">$0 Open Source</p>

			<h1 class="hero-title">
				<span>Self-hosted.</span>{' '}<span class="hero-title-muted">Bulletproof.</span>
			</h1>

			<p class="hero-motto">Spend more time on the valuable things in life.</p>

			<div class="hero-actions">
				<a
					href={DEPLOY_URL}
					target="_blank"
					rel="noopener noreferrer"
					class="btn-primary"
				>
					Deploy to Cloudflare ↗
				</a>
				<button
					type="button"
					class="btn-secondary"
					onclick={() => scrollToSlide('setup')}
				>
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

		<button
			type="button"
			class="scroll-cue"
			style="opacity: {cueOpacity};"
			aria-label="Scroll to next slide"
			onclick={() => scrollToSlide('apps')}
		>
			<svg
				width="20"
				height="20"
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				stroke-width="2"
				stroke-linecap="round"
				stroke-linejoin="round"
				aria-hidden="true"
			>
				<path d="m6 9 6 6 6-6" />
			</svg>
		</button>
	</section>

	<!-- Slide 2: Realistic iPhone — Apps Vanish (Interactive) -->
	<section id="apps" class="slide">
		<div class="slide-shell">
			<PhoneHomeSlide />
		</div>
	</section>

	<!-- Slide 3: Authentic Unmodified iOS Settings -->
	<section id="settings" class="slide">
		<div class="slide-shell">
			<PhoneSettingsSlide />
		</div>
	</section>

	<!-- Slide 4: Mac Kernel Lockdown (Single Real Santa Icon) -->
	<section id="mac" class="slide">
		<div class="slide-shell">
			<SantaMacSlide />
		</div>
	</section>

	<!-- Slide 5: Self-Hosted at $0/mo (Real Cloudflare Logo) -->
	<section id="cloud" class="slide">
		<div class="slide-shell stack-center">
			<div class="section-head" data-reveal>
				<h2 class="slide-title">Self-hosted. $0/mo.</h2>
				<p class="slide-sub">
					Runs privately on your own free Cloudflare Worker and Gateway. Zero third-party servers.
				</p>
			</div>

			<div class="cloud-stage" data-reveal>
				<ArchitectureDiagram />
			</div>
		</div>
	</section>

	<!-- Slide 6: Comparison — Unified Aesthetic Non-Repeating Matrix -->
	<section id="compare" class="slide">
		<div class="slide-shell stack-center">
			<div class="section-head" data-reveal>
				<h2 class="slide-title">Digital Focus Solutions</h2>
				<p class="slide-sub">
					Why regular focus apps fold the moment willpower dips.
				</p>
			</div>

			<div
				class="compare-matrix"
				role="table"
				aria-label="Comparison between consumer focus blockers and No Escape"
				data-reveal
			>
				<div class="matrix-row matrix-head" role="row">
					<div class="matrix-cell matrix-corner" role="columnheader" aria-hidden="true"></div>
					<div class="matrix-cell matrix-col-head consumer" role="columnheader">
						<span class="matrix-side-name consumer">Consumer blockers</span>
						<span class="matrix-tag warn">Paid · Easy to bypass</span>
					</div>
					<div class="matrix-cell matrix-col-head ours" role="columnheader">
						<span class="matrix-side-name ours">
							<BrandMark size={18} />
							<span>No Escape</span>
						</span>
						<span class="matrix-tag good">Free ($0) · Private · Bulletproof</span>
					</div>
				</div>

				{#each comparisons as row (row.surface)}
					<div class="matrix-row matrix-body-row" role="row">
						<div class="matrix-cell matrix-surface" role="rowheader">{row.surface}</div>
						<div class="matrix-cell matrix-val fail" role="cell">
							<span class="val-dash" aria-hidden="true"></span>
							<span>{row.consumer}</span>
						</div>
						<div class="matrix-cell matrix-val pass ours" role="cell">
							<svg
								class="val-check"
								width="14"
								height="14"
								viewBox="0 0 16 16"
								fill="none"
								aria-hidden="true"
							>
								<path
									d="M3.2 8.4 6.4 11.6 12.8 4.6"
									stroke="currentColor"
									stroke-width="2"
									stroke-linecap="round"
									stroke-linejoin="round"
								/>
							</svg>
							<span>{row.noEscape}</span>
						</div>
					</div>
				{/each}
			</div>
		</div>
	</section>

	<!-- Slide 7: 1-Command Setup + Boundaries + Footer -->
	<section id="setup" class="slide setup-slide">
		<div class="slide-shell setup-inner">
			<div class="section-head" data-reveal>
				<h2 class="slide-title">1-Command Setup.</h2>
				<p class="slide-sub">
					Deploy your Cloudflare Worker, then enroll Mac, iPhone, iPad, Android, or Windows.
				</p>
			</div>

			<div class="setup-wrap" data-reveal>
				<SetupGuide />
			</div>

			<!-- Honest Boundaries Strip -->
			<div class="boundaries" data-reveal>
				<div class="boundaries-head">Honest boundaries</div>
				<div class="boundaries-grid">
					{#each boundaries as item (item.title)}
						<div class="boundary-item">
							<h3>{item.title}</h3>
							<p>{item.detail}</p>
						</div>
					{/each}
				</div>
			</div>

			<footer class="site-footer">
				<div class="footer-brand-group">
					<div class="footer-brand">
						<BrandMark size={20} />
						<span>No Escape</span>
					</div>
					<p class="footer-motto">Spend more time on the valuable things in life.</p>
				</div>
				<div class="footer-links">
					<a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">GitHub</a>
					<a href={DEPLOY_URL} target="_blank" rel="noopener noreferrer">Deploy</a>
					<a
						href="https://github.com/evan1liu/no-escape/blob/main/LICENSE"
						target="_blank"
						rel="noopener noreferrer"
					>
						MIT License
					</a>
				</div>
			</footer>
		</div>
	</section>
</main>

<style>
	/* ── Slide 1: Hero ── */

	.hero-slide {
		overflow: clip;
		background: radial-gradient(
			ellipse 70% 50% at 50% 24%,
			rgba(110, 168, 254, 0.085) 0%,
			transparent 70%
		);
	}

	.hero-inner {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: clamp(16px, 2.7svh, 24px);
		will-change: transform, opacity;
	}

	.hero-eyebrow {
		font-size: 13px;
		font-weight: 600;
		letter-spacing: 0.03em;
		color: var(--fg-secondary);
		padding: 5px 14px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.04);
		border: 1px solid var(--hairline);
	}

	.hero-title {
		display: flex;
		flex-direction: column;
		align-items: center;
		font-size: clamp(3rem, min(7.6vw, 9.8svh), 5.65rem);
		font-weight: 800;
		line-height: 1.02;
		letter-spacing: -0.048em;
		max-width: 14ch;
	}

	.hero-title-muted {
		color: var(--fg-secondary);
	}

	.hero-motto {
		font-size: clamp(1.06rem, min(1.75vw, 2.35svh), 1.3rem);
		font-weight: 500;
		line-height: 1.45;
		letter-spacing: -0.015em;
		color: var(--fg-secondary);
		max-width: 44ch;
	}

	.hero-actions {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 10px;
		margin-top: 4px;
	}

	.hero-cmd {
		max-width: 100%;
		display: flex;
		justify-content: center;
	}

	.scroll-cue {
		position: absolute;
		left: 50%;
		bottom: clamp(14px, 2.6svh, 26px);
		transform: translateX(-50%);
		border: none;
		background: transparent;
		color: var(--fg-muted);
		padding: 6px;
		transition:
			opacity 160ms linear,
			color 160ms ease;
	}

	.scroll-cue:hover {
		color: var(--fg);
	}

	.scroll-cue svg {
		display: block;
		animation: cue-bob 2.4s ease-in-out infinite;
	}

	@keyframes cue-bob {
		0%,
		100% {
			transform: translateY(0);
			opacity: 0.55;
		}
		50% {
			transform: translateY(5px);
			opacity: 1;
		}
	}

	/* ── Centered Stack Slides (Cloud, Compare, Setup) ── */

	.stack-center {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: clamp(24px, 4svh, 40px);
	}

	.section-head {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: 12px;
	}

	.cloud-stage {
		width: 100%;
		max-width: 980px;
	}

	/* ── Slide 6: Unified Aesthetic Comparison Matrix ── */

	.compare-matrix {
		width: 100%;
		max-width: 940px;
		border-radius: 22px;
		background: rgba(13, 17, 24, 0.88);
		border: 1px solid rgba(255, 255, 255, 0.09);
		box-shadow:
			0 32px 80px -28px rgba(0, 0, 0, 0.88),
			0 1px 0 rgba(255, 255, 255, 0.06) inset;
		overflow: hidden;
		backdrop-filter: blur(18px);
		-webkit-backdrop-filter: blur(18px);
	}

	.matrix-row {
		display: grid;
		grid-template-columns: minmax(144px, 0.62fr) minmax(0, 1fr) minmax(0, 1.18fr);
		align-items: stretch;
	}

	.matrix-body-row {
		border-top: 1px solid rgba(255, 255, 255, 0.065);
		transition: background-color 150ms ease;
	}

	.matrix-body-row:hover {
		background: rgba(255, 255, 255, 0.015);
	}

	.matrix-cell {
		padding: 18px 24px;
		display: flex;
		align-items: center;
		min-width: 0;
	}

	.matrix-col-head {
		flex-direction: column;
		align-items: flex-start;
		justify-content: center;
		gap: 8px;
		padding: 22px 24px;
	}

	.matrix-col-head.ours {
		background: linear-gradient(
			180deg,
			rgba(110, 168, 254, 0.085) 0%,
			rgba(255, 255, 255, 0.036) 100%
		);
		box-shadow:
			inset 1px 0 0 rgba(255, 255, 255, 0.075),
			inset 0 1px 0 rgba(255, 255, 255, 0.14);
	}

	.matrix-val.ours {
		background: rgba(255, 255, 255, 0.032);
		box-shadow: inset 1px 0 0 rgba(255, 255, 255, 0.065);
	}

	.matrix-side-name {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		font-size: 16px;
		font-weight: 700;
		letter-spacing: -0.02em;
		line-height: 1.2;
	}

	.matrix-side-name.consumer {
		color: #b8c3d6;
	}

	.matrix-side-name.ours {
		color: var(--fg);
	}

	.matrix-tag {
		font-size: 11.5px;
		font-weight: 600;
		padding: 3px 10px;
		border-radius: 999px;
		white-space: nowrap;
		line-height: 1.35;
	}

	.matrix-tag.warn {
		color: #fca5a5;
		background: rgba(248, 113, 113, 0.09);
		border: 1px solid rgba(248, 113, 113, 0.22);
	}

	.matrix-tag.good {
		color: #86efac;
		background: rgba(74, 222, 128, 0.1);
		border: 1px solid rgba(74, 222, 128, 0.25);
	}

	.matrix-surface {
		font-size: 12px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.055em;
		color: var(--fg-muted);
	}

	.matrix-val {
		gap: 10px;
		font-size: 14.5px;
		line-height: 1.38;
	}

	.matrix-val.fail {
		color: var(--fg-secondary);
	}

	.matrix-val.pass {
		color: var(--fg);
		font-weight: 500;
	}

	.val-dash {
		width: 8px;
		height: 1.5px;
		border-radius: 999px;
		background: rgba(248, 113, 113, 0.45);
		flex-shrink: 0;
	}

	.val-check {
		color: var(--verified);
		flex-shrink: 0;
	}

	/* ── Slide 7: Setup + Boundaries + Footer ── */

	.setup-slide {
		justify-content: flex-start;
		padding-top: calc(var(--nav-h) + clamp(1.75rem, 4svh, 3rem));
		padding-bottom: 36px;
	}

	.setup-inner {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 32px;
	}

	.setup-wrap {
		width: 100%;
		max-width: 840px;
	}

	.boundaries {
		width: 100%;
		max-width: 840px;
		padding-top: 24px;
		border-top: 1px solid var(--hairline);
		display: flex;
		flex-direction: column;
		gap: 14px;
	}

	.boundaries-head {
		font-size: 12px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.05em;
		color: var(--fg-muted);
	}

	.boundaries-grid {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 16px 28px;
	}

	.boundary-item h3 {
		font-size: 13.5px;
		font-weight: 600;
		color: var(--fg);
		margin-bottom: 4px;
	}

	.boundary-item p {
		font-size: 13px;
		color: var(--fg-secondary);
		line-height: 1.45;
	}

	.site-footer {
		width: 100%;
		max-width: 840px;
		padding-top: 22px;
		border-top: 1px solid var(--hairline);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		font-size: 13px;
		color: var(--fg-muted);
	}

	.footer-brand-group {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.footer-brand {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		color: var(--fg);
		font-weight: 600;
	}

	.footer-motto {
		font-size: 12.5px;
		line-height: 1.4;
		color: var(--fg-muted);
	}

	.footer-links {
		display: flex;
		align-items: center;
		gap: 20px;
	}

	.footer-links a {
		color: var(--fg-secondary);
	}

	.footer-links a:hover {
		color: var(--fg);
	}

	/* ── Mobile Craftsmanship (390px) ── */

	@media (max-width: 760px) {
		.stack-center {
			gap: 18px;
		}

		.section-head {
			gap: 8px;
		}

		.compare-matrix {
			border-radius: 18px;
		}

		.matrix-corner {
			display: none;
		}

		.matrix-head {
			grid-template-columns: 46% 54%;
		}

		.matrix-body-row {
			grid-template-columns: 46% 54%;
		}

		.matrix-col-head {
			padding: 14px 12px 12px;
			gap: 5px;
		}

		.matrix-side-name {
			font-size: 13px;
			gap: 6px;
		}

		.matrix-tag {
			font-size: 10px;
			padding: 2px 7px;
			white-space: normal;
			border-radius: 8px;
		}

		.matrix-surface {
			grid-column: 1 / -1;
			padding: 10px 12px 2px;
			font-size: 10px;
			letter-spacing: 0.065em;
			background: linear-gradient(
				90deg,
				transparent 0,
				transparent 46%,
				rgba(255, 255, 255, 0.065) 46%,
				rgba(255, 255, 255, 0.065) calc(46% + 1px),
				rgba(255, 255, 255, 0.032) calc(46% + 1px)
			);
		}

		.matrix-val {
			align-items: flex-start;
			padding: 6px 12px 12px;
			gap: 6px;
			font-size: 12.5px;
			line-height: 1.32;
		}

		.val-dash {
			margin-top: 8px;
			width: 6px;
		}

		.val-check {
			width: 12px;
			height: 12px;
			margin-top: 2px;
		}

		.boundaries-grid {
			grid-template-columns: 1fr;
			gap: 14px;
		}
	}

	@media (max-width: 640px) {
		.hero-inner {
			gap: 16px;
		}

		.hero-title {
			font-size: clamp(2.65rem, 11.4vw, 3.25rem);
		}

		.hero-motto {
			font-size: 0.98rem;
		}

		.hero-actions {
			width: 100%;
			max-width: 340px;
		}

		.hero-actions .btn-primary {
			width: 100%;
		}

		.hero-actions .btn-secondary {
			flex: 1 1 calc(50% - 6px);
			padding: 0 12px;
		}

		.hero-cmd {
			width: 100%;
			max-width: 340px;
		}

		.site-footer {
			flex-direction: column;
			align-items: flex-start;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.scroll-cue svg {
			animation: none;
		}
	}
</style>
