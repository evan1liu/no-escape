<script lang="ts">
	import BrandMark from './BrandMark.svelte';

	export interface SlideItem {
		id: string;
		label: string;
	}

	let {
		slides,
		activeId,
		progress = 0,
		githubUrl,
		deployUrl,
		onSelect
	}: {
		slides: SlideItem[];
		activeId: string;
		progress?: number;
		githubUrl: string;
		deployUrl: string;
		onSelect: (id: string) => void;
	} = $props();

	let menuOpen = $state(false);
	let scrolled = $derived(progress > 0.015);

	function go(id: string) {
		menuOpen = false;
		onSelect(id);
	}
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && (menuOpen = false)} />

<header class={['top-nav', { scrolled, open: menuOpen }]}>
	<div class="nav-progress" aria-hidden="true">
		<div class="nav-progress-bar" style="transform: scaleX({progress})"></div>
	</div>

	<div class="slide-shell nav-bar">
		<a
			href="#hero"
			class="brand"
			aria-label="No Escape home"
			onclick={(e) => {
				e.preventDefault();
				go('hero');
			}}
		>
			<BrandMark size={26} />
			<span class="brand-name">No Escape</span>
		</a>

		<nav class="nav-pills" aria-label="Slides">
			{#each slides.slice(1) as item (item.id)}
				<a
					href="#{item.id}"
					class={['nav-pill', { active: activeId === item.id }]}
					aria-current={activeId === item.id ? 'true' : undefined}
					onclick={(e) => {
						e.preventDefault();
						go(item.id);
					}}
				>
					{item.label}
				</a>
			{/each}
		</nav>

		<div class="nav-actions">
			<a
				href={githubUrl}
				target="_blank"
				rel="noopener noreferrer"
				class="nav-text-link"
			>
				GitHub
			</a>
			<a
				href={deployUrl}
				target="_blank"
				rel="noopener noreferrer"
				class="nav-deploy-btn"
			>
				Deploy
			</a>
			<button
				type="button"
				class="menu-btn"
				aria-label={menuOpen ? 'Close menu' : 'Open menu'}
				aria-expanded={menuOpen}
				onclick={() => (menuOpen = !menuOpen)}
			>
				<svg
					width="18"
					height="18"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					stroke-width="2.2"
					stroke-linecap="round"
					aria-hidden="true"
				>
					{#if menuOpen}
						<path d="M18 6 6 18M6 6l12 12" />
					{:else}
						<path d="M4 8h16M4 16h16" />
					{/if}
				</svg>
			</button>
		</div>
	</div>

	{#if menuOpen}
		<nav class="slide-shell mobile-drawer" aria-label="Mobile navigation">
			<div class="mobile-card">
				{#each slides as item (item.id)}
					<a
						href="#{item.id}"
						class={['mobile-link', { active: activeId === item.id }]}
						onclick={(e) => {
							e.preventDefault();
							go(item.id);
						}}
					>
						<span>{item.label}</span>
						{#if activeId === item.id}
							<span class="mobile-dot" aria-hidden="true"></span>
						{/if}
					</a>
				{/each}
				<div class="mobile-ext-row">
					<a
						href={githubUrl}
						target="_blank"
						rel="noopener noreferrer"
						class="mobile-ext"
					>
						GitHub ↗
					</a>
					<a
						href={deployUrl}
						target="_blank"
						rel="noopener noreferrer"
						class="mobile-ext primary"
					>
						Deploy ↗
					</a>
				</div>
			</div>
		</nav>
	{/if}
</header>

<!-- Subtle Apple-style vertical slide progress rail (desktop) -->
<nav class="slide-dots" aria-label="Slide progress">
	{#each slides as item (item.id)}
		<button
			type="button"
			class={['dot-btn', { active: activeId === item.id }]}
			aria-label="Go to {item.label}"
			aria-current={activeId === item.id ? 'true' : undefined}
			onclick={() => go(item.id)}
		>
			<span class="dot-label">{item.label}</span>
			<span class="dot-pip" aria-hidden="true"></span>
		</button>
	{/each}
</nav>

<style>
	.top-nav {
		position: fixed;
		inset: 0 0 auto;
		z-index: 60;
		border-bottom: 1px solid transparent;
		transition:
			background-color 260ms ease,
			border-color 260ms ease;
	}

	.top-nav.scrolled,
	.top-nav.open {
		background: rgba(7, 9, 14, 0.84);
		backdrop-filter: blur(16px) saturate(1.25);
		-webkit-backdrop-filter: blur(16px) saturate(1.25);
		border-color: var(--hairline);
	}

	.nav-progress {
		position: absolute;
		inset: auto 0 0;
		height: 1.5px;
		background: transparent;
		pointer-events: none;
	}

	.nav-progress-bar {
		width: 100%;
		height: 100%;
		background: rgba(243, 246, 252, 0.42);
		transform-origin: left center;
		transition: transform 80ms linear;
	}

	.nav-bar {
		height: var(--nav-h);
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
	}

	.brand {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		color: var(--fg);
		font-weight: 700;
		font-size: 15px;
		letter-spacing: -0.02em;
		flex-shrink: 0;
	}

	.brand:hover {
		color: #ffffff;
	}

	.nav-pills {
		display: none;
		align-items: center;
		gap: 2px;
		padding: 3px;
		border-radius: 999px;
		background: rgba(13, 17, 24, 0.78);
		border: 1px solid var(--hairline);
	}

	.nav-pill {
		padding: 5px 12px;
		border-radius: 999px;
		font-size: 13px;
		font-weight: 500;
		color: var(--fg-secondary);
		transition:
			background-color 160ms ease,
			color 160ms ease;
	}

	.nav-pill:hover {
		color: var(--fg);
	}

	.nav-pill.active {
		background: var(--fg);
		color: var(--bg);
		font-weight: 600;
	}

	.nav-actions {
		display: flex;
		align-items: center;
		gap: 10px;
		flex-shrink: 0;
	}

	.nav-text-link {
		display: none;
		font-size: 13.5px;
		font-weight: 500;
		color: var(--fg-secondary);
		transition: color 140ms ease;
	}

	.nav-text-link:hover {
		color: var(--fg);
	}

	.nav-deploy-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		height: 32px;
		padding: 0 14px;
		border-radius: 999px;
		background: var(--fg);
		color: var(--bg);
		font-size: 13px;
		font-weight: 600;
		letter-spacing: -0.01em;
		transition:
			background-color 140ms ease,
			transform 160ms var(--ease-out-expo);
	}

	.nav-deploy-btn:hover {
		background: #ffffff;
		color: var(--bg);
		transform: translateY(-1px);
	}

	.menu-btn {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 34px;
		height: 34px;
		border-radius: 999px;
		border: 1px solid var(--hairline-strong);
		background: rgba(255, 255, 255, 0.04);
		color: var(--fg);
	}

	/* Mobile Drawer */
	.mobile-drawer {
		padding-top: 4px;
		padding-bottom: 14px;
	}

	.mobile-card {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 8px;
		border-radius: 16px;
		background: var(--surface);
		border: 1px solid var(--hairline-strong);
		box-shadow: 0 24px 48px -18px rgba(0, 0, 0, 0.85);
	}

	.mobile-link {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px 14px;
		border-radius: 10px;
		font-size: 15px;
		font-weight: 600;
		color: var(--fg-secondary);
	}

	.mobile-link.active {
		background: var(--surface-2);
		color: var(--fg);
	}

	.mobile-dot {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--fg);
	}

	.mobile-ext-row {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 8px;
		padding-top: 8px;
		margin-top: 6px;
		border-top: 1px solid var(--hairline);
	}

	.mobile-ext {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		height: 38px;
		border-radius: 10px;
		font-size: 13.5px;
		font-weight: 600;
		color: var(--fg);
		background: var(--surface-2);
		border: 1px solid var(--hairline);
	}

	.mobile-ext.primary {
		background: var(--fg);
		color: var(--bg);
		border-color: transparent;
	}

	/* Desktop Slide Progress Rail */
	.slide-dots {
		display: none;
		position: fixed;
		right: 20px;
		top: 50%;
		transform: translateY(-50%);
		z-index: 45;
		flex-direction: column;
		align-items: flex-end;
		gap: 10px;
	}

	.dot-btn {
		display: inline-flex;
		align-items: center;
		gap: 8px;
		padding: 3px 2px;
		border: none;
		background: transparent;
		color: var(--fg-muted);
	}

	.dot-label {
		font-size: 11px;
		font-weight: 600;
		letter-spacing: 0.01em;
		color: var(--fg-secondary);
		opacity: 0;
		transform: translateX(4px);
		transition:
			opacity 160ms ease,
			transform 160ms ease;
		pointer-events: none;
	}

	.dot-btn:hover .dot-label,
	.dot-btn:focus-visible .dot-label {
		opacity: 1;
		transform: translateX(0);
	}

	.dot-pip {
		width: 6px;
		height: 6px;
		border-radius: 999px;
		background: rgba(255, 255, 255, 0.24);
		transition:
			height 220ms var(--ease-out-expo),
			background-color 180ms ease;
	}

	.dot-btn:hover .dot-pip {
		background: rgba(255, 255, 255, 0.55);
	}

	.dot-btn.active .dot-pip {
		height: 20px;
		background: var(--fg);
	}

	@media (min-width: 960px) {
		.nav-pills {
			display: inline-flex;
		}
		.nav-text-link {
			display: inline-flex;
		}
		.menu-btn {
			display: none;
		}
	}

	@media (min-width: 1200px) {
		.slide-dots {
			display: flex;
		}
	}
</style>
