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
			detail: 'Supported via Private DNS (DoH); full OS MDM targets Mac, iPhone, iPad, and Windows.'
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
			<div class="hero-mark">
				<BrandMark size={48} />
			</div>

			<p class="hero-eyebrow">$0 · Open Source · Self-Hosted</p>

			<h1 class="hero-title">
				<span>No Escape.</span>
				<span class="hero-title-muted">Focus without off-switches.</span>
			</h1>

			<p class="hero-sub">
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

	<!-- Slide 6: Comparison — Paid Blockers vs. OS Lockdown -->
	<section id="compare" class="slide">
		<div class="slide-shell stack-center">
			<div class="section-head" data-reveal>
				<h2 class="slide-title">Paid blockers vs. OS lockdown.</h2>
				<p class="slide-sub">
					Why regular focus apps fold the moment willpower dips.
				</p>
			</div>

			<div class="compare-grid" data-reveal>
				<!-- Consumer Blockers Side -->
				<div class="compare-col consumer">
					<div class="compare-col-head">
						<span class="compare-side-name">Consumer blockers</span>
						<span class="compare-tag warn">Paid · Easy to bypass</span>
					</div>
					<ul class="compare-list">
						{#each comparisons as row (row.surface)}
							<li class="compare-item">
								<span class="compare-surface">{row.surface}</span>
								<span class="compare-val fail">{row.consumer}</span>
							</li>
						{/each}
					</ul>
				</div>

				<!-- No Escape Side -->
				<div class="compare-col ours">
					<div class="compare-col-head">
						<span class="compare-side-name">
							<BrandMark size={20} />
							<span>No Escape</span>
						</span>
						<span class="compare-tag good">Free ($0) · Private · Bulletproof</span>
					</div>
					<ul class="compare-list">
						{#each comparisons as row (row.surface)}
							<li class="compare-item">
								<span class="compare-surface">{row.surface}</span>
								<span class="compare-val pass">{row.noEscape}</span>
							</li>
						{/each}
					</ul>
				</div>
			</div>
		</div>
	</section>

	<!-- Slide 7: 1-Command Setup + Boundaries + Footer -->
	<section id="setup" class="slide setup-slide">
		<div class="slide-shell setup-inner">
			<div class="section-head" data-reveal>
				<h2 class="slide-title">1-Command Setup.</h2>
				<p class="slide-sub">
					Deploy your Cloudflare Worker, then enroll Mac, iPhone, iPad, or Windows.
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
				<div class="footer-brand">
					<BrandMark size={20} />
					<span>No Escape</span>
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
			rgba(110, 168, 254, 0.08) 0%,
			transparent 70%
		);
	}

	.hero-inner {
		display: flex;
		flex-direction: column;
		align-items: center;
		text-align: center;
		gap: clamp(14px, 2.2svh, 22px);
		will-change: transform, opacity;
	}

	.hero-mark {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		filter: drop-shadow(0 12px 32px rgba(0, 0, 0, 0.55));
	}

	.hero-eyebrow {
		font-size: 13px;
		font-weight: 600;
		letter-spacing: 0.02em;
		color: var(--fg-secondary);
		padding: 5px 14px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.04);
		border: 1px solid var(--hairline);
	}

	.hero-title {
		display: flex;
		flex-direction: column;
		font-size: clamp(2.45rem, min(6.2vw, 7.6svh), 4.75rem);
		font-weight: 800;
		line-height: 1.04;
		letter-spacing: -0.045em;
		max-width: 18ch;
	}

	.hero-title-muted {
		color: var(--fg-secondary);
	}

	.hero-sub {
		font-size: clamp(0.98rem, min(1.55vw, 2.2svh), 1.18rem);
		color: var(--fg-secondary);
		max-width: 48ch;
		line-height: 1.5;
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
		margin-top: 4px;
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

	/* ── Slide 6: Comparison ── */

	.compare-grid {
		width: 100%;
		max-width: 920px;
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 18px;
	}

	.compare-col {
		border-radius: 20px;
		padding: 24px;
		background: var(--surface);
		border: 1px solid var(--hairline);
		display: flex;
		flex-direction: column;
		gap: 18px;
	}

	.compare-col.ours {
		border-color: rgba(243, 246, 252, 0.22);
		background: linear-gradient(180deg, rgba(255, 255, 255, 0.04) 0%, var(--surface) 100%);
	}

	.compare-col-head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		padding-bottom: 14px;
		border-bottom: 1px solid var(--hairline);
	}

	.compare-side-name {
		display: inline-flex;
		align-items: center;
		gap: 9px;
		font-size: 16px;
		font-weight: 700;
		letter-spacing: -0.02em;
		color: var(--fg);
	}

	.compare-tag {
		font-size: 11.5px;
		font-weight: 600;
		padding: 4px 10px;
		border-radius: 999px;
		white-space: nowrap;
	}

	.compare-tag.warn {
		color: #fca5a5;
		background: rgba(248, 113, 113, 0.1);
		border: 1px solid rgba(248, 113, 113, 0.25);
	}

	.compare-tag.good {
		color: #86efac;
		background: rgba(74, 222, 128, 0.1);
		border: 1px solid rgba(74, 222, 128, 0.26);
	}

	.compare-list {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
	}

	.compare-item {
		display: flex;
		flex-direction: column;
		gap: 3px;
		padding: 12px 0;
	}

	.compare-item + .compare-item {
		border-top: 1px solid var(--hairline);
	}

	.compare-surface {
		font-size: 11.5px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		color: var(--fg-muted);
	}

	.compare-val {
		font-size: 14.5px;
		line-height: 1.35;
	}

	.compare-val.fail {
		color: var(--fg-secondary);
	}

	.compare-val.pass {
		color: var(--fg);
		font-weight: 500;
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

	.footer-brand {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		color: var(--fg);
		font-weight: 600;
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

		.compare-grid {
			grid-template-columns: 1fr;
			gap: 10px;
		}

		.compare-col {
			padding: 14px 16px;
			gap: 8px;
			border-radius: 16px;
		}

		.compare-col-head {
			padding-bottom: 10px;
		}

		.compare-item {
			padding: 6px 0;
			gap: 1px;
		}

		.compare-surface {
			font-size: 10.5px;
		}

		.compare-val {
			font-size: 13.5px;
		}

		.boundaries-grid {
			grid-template-columns: 1fr;
			gap: 14px;
		}
	}

	@media (max-width: 640px) {
		.hero-title {
			font-size: clamp(2.15rem, 9.6vw, 2.75rem);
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
