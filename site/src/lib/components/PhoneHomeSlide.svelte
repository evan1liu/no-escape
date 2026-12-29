<script lang="ts">
	import { onMount } from 'svelte';

	type HomeMode = 'free' | 'locked';

	interface HomeApp {
		id: string;
		name: string;
		icon: string;
		distracting?: boolean;
	}

	const HOME_APPS: HomeApp[] = [
		{ id: 'calendar', name: 'Calendar', icon: '/icons/ios-calendar.svg' },
		{ id: 'notes', name: 'Notes', icon: '/icons/ios-notes.svg' },
		{ id: 'settings', name: 'Settings', icon: '/icons/ios-settings.svg' },
		{ id: 'instagram', name: 'Instagram', icon: '/icons/instagram.png', distracting: true },
		{ id: 'x', name: 'X', icon: '/icons/x.png', distracting: true },
		{ id: 'tiktok', name: 'TikTok', icon: '/icons/tiktok.png', distracting: true },
		{ id: 'youtube', name: 'YouTube', icon: '/icons/youtube.png', distracting: true },
		{ id: 'reddit', name: 'Reddit', icon: '/icons/reddit.png', distracting: true },
		{ id: 'twitch', name: 'Twitch', icon: '/icons/twitch.png', distracting: true }
	];

	const DOCK_APPS: HomeApp[] = [
		{ id: 'phone', name: 'Phone', icon: '/icons/ios-phone.svg' },
		{ id: 'messages', name: 'Messages', icon: '/icons/ios-messages.svg' },
		{ id: 'safari', name: 'Safari', icon: '/icons/ios-safari.svg' },
		{ id: 'mail', name: 'Mail', icon: '/icons/ios-mail.svg' }
	];

	let mode = $state<HomeMode>('locked');
	let userInteracted = $state(false);

	const visibleApps = $derived(
		mode === 'locked' ? HOME_APPS.filter((a) => !a.distracting) : HOME_APPS
	);

	function selectMode(next: HomeMode) {
		userInteracted = true;
		mode = next;
	}

	onMount(() => {
		const params = new URLSearchParams(window.location.search);
		const forced = params.get('apps');
		if (forced === 'free' || forced === 'locked') {
			mode = forced;
			userInteracted = true;
			return;
		}

		const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
		if (prefersReduced) return;

		const timer = setInterval(() => {
			if (userInteracted) {
				clearInterval(timer);
				return;
			}
			mode = mode === 'free' ? 'locked' : 'free';
		}, 3400);

		return () => clearInterval(timer);
	});
</script>

<div class="slide-split">
	<div class="slide-copy" data-reveal>
		<h2 class="slide-title">Apps vanish.</h2>
		<p class="slide-sub">
			Supervised Apple MDM hides blocked apps directly from iOS. No overlay screen to dismiss.
		</p>

		<div class="controls">
			<div class="segmented-pill" role="tablist" aria-label="iPhone Home Screen state">
				<button
					type="button"
					role="tab"
					aria-selected={mode === 'free'}
					class={['seg-btn', { active: mode === 'free' }]}
					onclick={() => selectMode('free')}
				>
					Free
				</button>
				<button
					type="button"
					role="tab"
					aria-selected={mode === 'locked'}
					class={['seg-btn', { active: mode === 'locked', locked: mode === 'locked' }]}
					onclick={() => selectMode('locked')}
				>
					Locked
				</button>
			</div>
			<p class="state-caption">
				{mode === 'free'
					? 'Outside focus session · all apps visible'
					: '6 distracting apps hidden natively by iOS'}
			</p>
		</div>
	</div>

	<div class="slide-stage" data-reveal>
		<div class="iphone-shell" aria-label="Realistic iPhone Home Screen demonstration">
			<div class="side-btn silent" aria-hidden="true"></div>
			<div class="side-btn vol-up" aria-hidden="true"></div>
			<div class="side-btn vol-down" aria-hidden="true"></div>
			<div class="side-btn power" aria-hidden="true"></div>

			<div class="iphone-screen">
				<div class="wallpaper" aria-hidden="true"></div>

				<!-- Authentic Status Bar + Clean Black Dynamic Island -->
				<div class="status-bar">
					<span class="status-time tabular">9:41</span>
					<div class="dynamic-island" aria-hidden="true">
						<span class="di-lens"></span>
					</div>
					<div class="status-right" aria-hidden="true">
						<svg class="status-svg" width="14" height="10" viewBox="0 0 15 10" fill="currentColor">
							<rect x="0" y="6.5" width="2.4" height="3.5" rx="0.7" />
							<rect x="3.8" y="4.5" width="2.4" height="5.5" rx="0.7" />
							<rect x="7.6" y="2.2" width="2.4" height="7.8" rx="0.7" />
							<rect x="11.4" y="0" width="2.4" height="10" rx="0.7" />
						</svg>
						<span class="status-5g">5G</span>
						<span class="battery">
							<span class="battery-fill"></span>
						</span>
					</div>
				</div>

				<!-- Authentic iOS Home Screen -->
				<div class="home-content">
					<div class="app-grid">
						{#each visibleApps as app (app.id)}
							<div class="app-tile">
								<div class="app-icon-mask">
									<img src={app.icon} alt={app.name} class="app-icon-img" />
								</div>
								<span class="app-label">{app.name}</span>
							</div>
						{/each}
					</div>

					<div class="home-spacer"></div>

					<div class="page-dots" aria-hidden="true">
						<span class="dot active"></span>
						<span class="dot"></span>
					</div>

					<div class="ios-dock">
						{#each DOCK_APPS as app (app.id)}
							<div class="dock-icon-mask" title={app.name}>
								<img src={app.icon} alt={app.name} class="app-icon-img" />
							</div>
						{/each}
					</div>
				</div>

				<div class="home-indicator" aria-hidden="true"></div>
			</div>
		</div>
	</div>
</div>

<style>
	.controls {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 10px;
		margin-top: 8px;
	}

	@media (min-width: 960px) {
		.controls {
			align-items: flex-start;
		}
	}

	.segmented-pill {
		display: inline-flex;
		gap: 4px;
		padding: 4px;
		border-radius: 999px;
		background: var(--surface);
		border: 1px solid var(--hairline-strong);
	}

	.seg-btn {
		border: none;
		border-radius: 999px;
		padding: 8px 20px;
		font-size: 13.5px;
		font-weight: 600;
		background: transparent;
		color: var(--fg-secondary);
		transition:
			background-color 160ms ease,
			color 160ms ease;
	}

	.seg-btn:hover {
		color: var(--fg);
	}

	.seg-btn.active {
		background: var(--surface-3);
		color: var(--fg);
	}

	.seg-btn.active.locked {
		background: var(--fg);
		color: var(--bg);
	}

	.state-caption {
		font-size: 13px;
		color: var(--fg-muted);
		font-weight: 500;
	}

	/* Photorealistic Titanium iPhone 16 Pro Hardware Frame */
	.iphone-shell {
		position: relative;
		width: 288px;
		height: 586px;
		padding: 10px;
		border-radius: 48px;
		background: linear-gradient(155deg, #3c4250 0%, #20242e 45%, #12151d 100%);
		box-shadow:
			0 32px 72px -18px rgba(0, 0, 0, 0.82),
			0 0 0 1px rgba(255, 255, 255, 0.14) inset,
			0 0 0 2px #05070b;
		user-select: none;
	}

	.side-btn {
		position: absolute;
		width: 3px;
		border-radius: 2px;
		background: #3a404d;
	}
	.silent {
		left: -3px;
		top: 96px;
		height: 24px;
	}
	.vol-up {
		left: -3px;
		top: 138px;
		height: 44px;
	}
	.vol-down {
		left: -3px;
		top: 192px;
		height: 44px;
	}
	.power {
		right: -3px;
		top: 158px;
		height: 66px;
	}

	.iphone-screen {
		position: relative;
		width: 100%;
		height: 100%;
		border-radius: 38px;
		overflow: hidden;
		background: #080d1a;
		display: flex;
		flex-direction: column;
		box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.7) inset;
	}

	.wallpaper {
		position: absolute;
		inset: 0;
		background:
			radial-gradient(circle at 22% 16%, rgba(84, 134, 255, 0.44) 0%, transparent 52%),
			radial-gradient(circle at 82% 38%, rgba(126, 76, 214, 0.36) 0%, transparent 54%),
			radial-gradient(circle at 46% 84%, rgba(30, 128, 198, 0.32) 0%, transparent 52%),
			linear-gradient(175deg, #0b1428 0%, #090e1c 56%, #070a14 100%);
	}

	/* Status Bar + Clean Dynamic Island */
	.status-bar {
		position: relative;
		z-index: 3;
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 13px 20px 8px;
		color: #ffffff;
	}

	.status-time {
		font-size: 12.5px;
		font-weight: 600;
		letter-spacing: -0.01em;
		width: 44px;
	}

	.dynamic-island {
		width: 82px;
		height: 23px;
		border-radius: 999px;
		background: #000000;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		padding-right: 7px;
	}

	.di-lens {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: radial-gradient(circle at 35% 35%, #23335a 0%, #090d16 70%);
		box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.08);
	}

	.status-right {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 4px;
		width: 54px;
	}

	.status-svg {
		display: block;
		opacity: 0.95;
	}

	.status-5g {
		font-size: 9.5px;
		font-weight: 700;
		letter-spacing: -0.02em;
	}

	.battery {
		position: relative;
		width: 20px;
		height: 10px;
		border-radius: 3px;
		border: 1px solid rgba(255, 255, 255, 0.58);
		padding: 1.5px;
		display: flex;
		align-items: center;
	}

	.battery::after {
		content: '';
		position: absolute;
		right: -2.5px;
		top: 2.5px;
		width: 1.5px;
		height: 3.5px;
		border-radius: 0 1px 1px 0;
		background: rgba(255, 255, 255, 0.58);
	}

	.battery-fill {
		width: 82%;
		height: 100%;
		border-radius: 1px;
		background: #ffffff;
	}

	/* Home Screen */
	.home-content {
		position: relative;
		z-index: 2;
		flex: 1;
		display: flex;
		flex-direction: column;
		padding: 18px 18px 10px;
	}

	.app-grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 16px 14px;
		padding: 4px 4px 0;
	}

	.app-tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 5px;
		animation: tile-in 240ms var(--ease-out-expo);
	}

	@keyframes tile-in {
		from {
			opacity: 0;
			transform: scale(0.84);
		}
		to {
			opacity: 1;
			transform: scale(1);
		}
	}

	.app-icon-mask {
		width: 54px;
		height: 54px;
		border-radius: 13px;
		overflow: hidden;
		background: #141923;
		box-shadow: 0 6px 14px rgba(0, 0, 0, 0.36);
	}

	.app-icon-img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.app-label {
		font-size: 10.5px;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.94);
		text-shadow: 0 1px 4px rgba(0, 0, 0, 0.55);
		line-height: 1.1;
		text-align: center;
	}

	.home-spacer {
		flex: 1;
	}

	.page-dots {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 5px;
		margin-bottom: 11px;
	}

	.dot {
		width: 5px;
		height: 5px;
		border-radius: 50%;
		background: rgba(255, 255, 255, 0.34);
	}

	.dot.active {
		background: #ffffff;
	}

	.ios-dock {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: 10px;
		padding: 10px 12px;
		border-radius: 26px;
		background: rgba(255, 255, 255, 0.16);
		backdrop-filter: blur(22px);
		-webkit-backdrop-filter: blur(22px);
		box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.22) inset;
	}

	.dock-icon-mask {
		width: 48px;
		height: 48px;
		border-radius: 12px;
		overflow: hidden;
		margin: 0 auto;
	}

	.home-indicator {
		position: relative;
		z-index: 3;
		width: 102px;
		height: 4px;
		border-radius: 2px;
		background: rgba(255, 255, 255, 0.85);
		margin: 0 auto 7px;
	}

	@media (max-width: 640px) {
		.iphone-shell {
			width: 256px;
			height: 520px;
			padding: 9px;
			border-radius: 44px;
		}
		.iphone-screen {
			border-radius: 35px;
		}
		.app-icon-mask {
			width: 48px;
			height: 48px;
			border-radius: 11.5px;
		}
		.dock-icon-mask {
			width: 43px;
			height: 43px;
			border-radius: 10.5px;
		}
		.home-content {
			padding: 14px 14px 8px;
		}
		.app-grid {
			gap: 14px 10px;
		}
	}
</style>
