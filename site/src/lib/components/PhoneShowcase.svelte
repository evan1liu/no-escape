<script lang="ts">
	import { onMount } from 'svelte';

	type PhoneView = 'free' | 'locked' | 'settings';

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

	let view = $state<PhoneView>('free');
	let userInteracted = $state(false);

	const visibleApps = $derived(
		view === 'locked' ? HOME_APPS.filter((a) => !a.distracting) : HOME_APPS
	);

	const statusCaption = $derived(
		view === 'free'
			? 'Outside focus session'
			: view === 'locked'
				? 'Blocked apps vanish natively'
				: 'OS off-switches disabled'
	);

	function selectView(next: PhoneView) {
		userInteracted = true;
		view = next;
	}

	onMount(() => {
		const params = new URLSearchParams(window.location.search);
		const forced = params.get('phone');
		if (forced === 'free' || forced === 'locked' || forced === 'settings') {
			view = forced;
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
			view = view === 'free' ? 'locked' : view === 'locked' ? 'settings' : 'free';
		}, 3400);

		return () => clearInterval(timer);
	});
</script>

<div class="showcase">
	<!-- Photorealistic Titanium iPhone Frame -->
	<div class="iphone-shell" aria-label="Interactive iPhone demonstration">
		<div class="side-btn silent" aria-hidden="true"></div>
		<div class="side-btn vol-up" aria-hidden="true"></div>
		<div class="side-btn vol-down" aria-hidden="true"></div>
		<div class="side-btn power" aria-hidden="true"></div>

		<div class={['iphone-screen', { 'settings-bg': view === 'settings' }]}>
			<!-- Authentic Dark iOS Mesh Wallpaper (Home Screen) -->
			<div class="wallpaper" aria-hidden="true"></div>

			<!-- Status Bar + Dynamic Island -->
			<div class="status-bar">
				<span class="status-time tabular">9:41</span>
				<div class="dynamic-island" aria-hidden="true">
					<span class="di-lens"></span>
				</div>
				<div class="status-right" aria-hidden="true">
					<svg class="status-svg" width="15" height="10" viewBox="0 0 15 10" fill="currentColor">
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

			{#if view !== 'settings'}
				<!-- Home Screen -->
				<div class="home-content">
					<div class="focus-pill-slot">
						{#if view === 'locked'}
							<div class="focus-pill">
								<img src="/icons/no-escape.svg" alt="" class="pill-shield" />
								<span>Deep Work · 2h 14m</span>
							</div>
						{/if}
					</div>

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

					<!-- Page Dots -->
					<div class="page-dots" aria-hidden="true">
						<span class="dot active"></span>
						<span class="dot"></span>
					</div>

					<!-- Frosted Glass iOS Dock -->
					<div class="ios-dock">
						{#each DOCK_APPS as app (app.id)}
							<div class="dock-icon-mask" title={app.name}>
								<img src={app.icon} alt={app.name} class="app-icon-img" />
							</div>
						{/each}
					</div>
				</div>
			{:else}
				<!-- Authentic iOS Dark Settings View -->
				<div class="ios-settings">
					<div class="settings-nav">
						<span class="settings-back">‹ General</span>
						<span class="settings-nav-title">Device Management</span>
					</div>

					<div class="settings-group">
						<div class="settings-profile-head">
							<img src="/icons/no-escape.svg" alt="No Escape" class="profile-logo" />
							<div class="profile-meta">
								<span class="profile-name">No Escape MDM</span>
								<span class="profile-sub">Supervised · Verified</span>
							</div>
						</div>
						<div class="settings-row">
							<span>Remove Management</span>
							<span class="row-locked">Unavailable</span>
						</div>
					</div>

					<div class="settings-section-label">LOCKED RESTRICTIONS</div>
					<div class="settings-group">
						<div class="settings-row">
							<span>Encrypted DNS</span>
							<span class="row-verified">Active</span>
						</div>
						<div class="settings-row">
							<span>Add VPN Configuration</span>
							<span class="row-disabled">Disabled</span>
						</div>
						<div class="settings-row">
							<span>Set Date Automatically</span>
							<span class="ios-toggle-locked" aria-label="Locked on">
								<span class="ios-knob"></span>
							</span>
						</div>
						<div class="settings-row">
							<span>Erase All Content</span>
							<span class="row-disabled">Blocked</span>
						</div>
					</div>

					<p class="settings-foot">
						Supervised via Apple Configurator. No in-OS off-switch.
					</p>
				</div>
			{/if}

			<!-- Home Indicator -->
			<div class="home-indicator" aria-hidden="true"></div>
		</div>
	</div>

	<!-- Compact Interactive Switcher -->
	<div class="showcase-controls">
		<div class="mode-pills" role="tablist" aria-label="iPhone demo state">
			<button
				type="button"
				role="tab"
				aria-selected={view === 'free'}
				class={['mode-btn', { active: view === 'free' }]}
				onclick={() => selectView('free')}
			>
				Free
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={view === 'locked'}
				class={['mode-btn', { active: view === 'locked', locked: view === 'locked' }]}
				onclick={() => selectView('locked')}
			>
				Locked
			</button>
			<button
				type="button"
				role="tab"
				aria-selected={view === 'settings'}
				class={['mode-btn', { active: view === 'settings' }]}
				onclick={() => selectView('settings')}
			>
				Settings
			</button>
		</div>
		<span class="mode-caption">{statusCaption}</span>
	</div>
</div>

<style>
	.showcase {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 16px;
		flex-shrink: 0;
	}

	/* Titanium iPhone 16 Pro Hardware Shell */
	.iphone-shell {
		position: relative;
		width: 286px;
		height: 582px;
		padding: 10px;
		border-radius: 48px;
		background: linear-gradient(145deg, #4b4f58 0%, #262930 35%, #1a1d23 70%, #3a3e46 100%);
		box-shadow:
			0 28px 64px rgba(0, 0, 0, 0.65),
			0 0 0 1px rgba(255, 255, 255, 0.14),
			inset 0 0 0 1.5px rgba(255, 255, 255, 0.12);
	}

	.side-btn {
		position: absolute;
		width: 3px;
		background: #3b3f48;
		border-radius: 2px;
	}

	.side-btn.silent {
		left: -2.5px;
		top: 96px;
		height: 24px;
	}

	.side-btn.vol-up {
		left: -2.5px;
		top: 138px;
		height: 44px;
	}

	.side-btn.vol-down {
		left: -2.5px;
		top: 192px;
		height: 44px;
	}

	.side-btn.power {
		right: -2.5px;
		top: 156px;
		height: 64px;
	}

	.iphone-screen {
		position: relative;
		width: 100%;
		height: 100%;
		border-radius: 39px;
		overflow: hidden;
		background: #060911;
		display: flex;
		flex-direction: column;
		box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.06);
	}

	.iphone-screen.settings-bg {
		background: #000000;
	}

	/* Authentic Dark iOS Wallpaper */
	.wallpaper {
		position: absolute;
		inset: 0;
		background:
			radial-gradient(ellipse 95% 65% at 15% 18%, rgba(56, 114, 214, 0.42) 0%, transparent 62%),
			radial-gradient(ellipse 85% 60% at 88% 35%, rgba(92, 62, 186, 0.34) 0%, transparent 58%),
			radial-gradient(ellipse 90% 55% at 50% 92%, rgba(28, 92, 168, 0.36) 0%, transparent 65%),
			linear-gradient(180deg, #0b1326 0%, #090e1d 52%, #070b15 100%);
		transition: opacity 220ms ease;
		pointer-events: none;
	}

	.iphone-screen.settings-bg .wallpaper {
		opacity: 0;
	}

	/* Status Bar & Dynamic Island */
	.status-bar {
		position: relative;
		z-index: 3;
		display: grid;
		grid-template-columns: 1fr auto 1fr;
		align-items: center;
		padding: 12px 18px 8px;
		color: #ffffff;
	}

	.status-time {
		font-size: 13px;
		font-weight: 600;
		letter-spacing: -0.02em;
	}

	.dynamic-island {
		width: 82px;
		height: 24px;
		border-radius: 14px;
		background: #000000;
		display: flex;
		align-items: center;
		justify-content: flex-end;
		padding-right: 8px;
		box-shadow: 0 0 0 0.5px rgba(255, 255, 255, 0.08);
	}

	.di-lens {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: radial-gradient(circle at 35% 35%, #2e4874, #090d16 65%);
		box-shadow: inset 0 0 0 1px rgba(110, 168, 254, 0.25);
	}

	.status-right {
		display: flex;
		align-items: center;
		justify-content: flex-end;
		gap: 5px;
		font-size: 10px;
		font-weight: 600;
	}

	.status-svg {
		display: block;
		opacity: 0.95;
	}

	.status-5g {
		font-size: 10px;
		letter-spacing: -0.02em;
	}

	.battery {
		position: relative;
		width: 20px;
		height: 10px;
		border-radius: 3px;
		border: 1px solid rgba(255, 255, 255, 0.65);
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
		height: 4px;
		border-radius: 0 1px 1px 0;
		background: rgba(255, 255, 255, 0.65);
	}

	.battery-fill {
		width: 82%;
		height: 100%;
		border-radius: 1.2px;
		background: #ffffff;
	}

	/* Home Screen Content */
	.home-content {
		position: relative;
		z-index: 2;
		flex: 1;
		display: flex;
		flex-direction: column;
		padding: 10px 16px 14px;
	}

	.focus-pill-slot {
		height: 30px;
		display: flex;
		align-items: center;
		justify-content: center;
		margin-bottom: 10px;
	}

	.focus-pill {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		padding: 4px 10px;
		border-radius: 999px;
		background: rgba(15, 23, 42, 0.72);
		border: 1px solid rgba(110, 168, 254, 0.35);
		backdrop-filter: blur(12px);
		color: #e2ecff;
		font-size: 11px;
		font-weight: 500;
		letter-spacing: -0.01em;
		animation: pill-in 220ms ease-out;
	}

	.pill-shield {
		width: 14px;
		height: 14px;
		border-radius: 3px;
	}

	@keyframes pill-in {
		from {
			opacity: 0;
			transform: translateY(-4px) scale(0.96);
		}
		to {
			opacity: 1;
			transform: translateY(0) scale(1);
		}
	}

	.app-grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 15px 10px;
		align-items: start;
	}

	.app-tile {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 4px;
		animation: icon-pop 240ms cubic-bezier(0.22, 1, 0.36, 1);
	}

	@keyframes icon-pop {
		from {
			opacity: 0;
			transform: scale(0.72);
		}
		to {
			opacity: 1;
			transform: scale(1);
		}
	}

	.app-icon-mask,
	.dock-icon-mask {
		width: 48px;
		height: 48px;
		border-radius: 11.5px;
		overflow: hidden;
		background: #141821;
		box-shadow: 0 4px 12px rgba(0, 0, 0, 0.35);
		flex-shrink: 0;
	}

	.app-icon-img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		display: block;
	}

	.app-label {
		font-size: 10px;
		font-weight: 500;
		color: rgba(255, 255, 255, 0.94);
		text-shadow: 0 1px 3px rgba(0, 0, 0, 0.55);
		letter-spacing: -0.01em;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		max-width: 56px;
		line-height: 1.2;
	}

	.home-spacer {
		flex: 1;
	}

	.page-dots {
		display: flex;
		justify-content: center;
		gap: 6px;
		margin-bottom: 12px;
	}

	.dot {
		width: 5.5px;
		height: 5.5px;
		border-radius: 50%;
		background: rgba(255, 255, 255, 0.3);
	}

	.dot.active {
		background: rgba(255, 255, 255, 0.92);
	}

	/* Frosted Glass Dock */
	.ios-dock {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		justify-items: center;
		gap: 8px;
		padding: 10px 10px;
		border-radius: 24px;
		background: rgba(255, 255, 255, 0.14);
		backdrop-filter: blur(22px);
		border: 1px solid rgba(255, 255, 255, 0.12);
		margin-bottom: 6px;
	}

	/* Authentic iOS Settings View */
	.ios-settings {
		position: relative;
		z-index: 2;
		flex: 1;
		padding: 8px 14px 16px;
		display: flex;
		flex-direction: column;
		gap: 12px;
		color: #ffffff;
	}

	.settings-nav {
		display: flex;
		flex-direction: column;
		gap: 4px;
	}

	.settings-back {
		font-size: 12px;
		color: #4ea1ff;
		font-weight: 500;
	}

	.settings-nav-title {
		font-size: 18px;
		font-weight: 700;
		letter-spacing: -0.025em;
		color: #ffffff;
	}

	.settings-section-label {
		font-size: 10px;
		font-weight: 600;
		letter-spacing: 0.04em;
		color: #8e8e93;
		padding-left: 10px;
		margin-bottom: -6px;
	}

	.settings-group {
		background: #1c1c1e;
		border-radius: 12px;
		overflow: hidden;
	}

	.settings-profile-head {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 12px;
		border-bottom: 1px solid rgba(255, 255, 255, 0.08);
	}

	.profile-logo {
		width: 32px;
		height: 32px;
		border-radius: 8px;
	}

	.profile-meta {
		display: flex;
		flex-direction: column;
		gap: 1px;
	}

	.profile-name {
		font-size: 13px;
		font-weight: 600;
		color: #ffffff;
	}

	.profile-sub {
		font-size: 11px;
		color: #4ade80;
	}

	.settings-row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 10px 12px;
		font-size: 12px;
		color: #f2f2f7;
		border-bottom: 1px solid rgba(255, 255, 255, 0.07);
	}

	.settings-row:last-child {
		border-bottom: none;
	}

	.row-locked {
		font-size: 11px;
		font-weight: 500;
		color: #f87171;
	}

	.row-verified {
		font-size: 11px;
		font-weight: 500;
		color: #4ade80;
	}

	.row-disabled {
		font-size: 11px;
		color: #8e8e93;
	}

	.ios-toggle-locked {
		width: 34px;
		height: 20px;
		border-radius: 10px;
		background: rgba(52, 199, 89, 0.55);
		padding: 2px;
		display: flex;
		justify-content: flex-end;
		align-items: center;
	}

	.ios-knob {
		width: 16px;
		height: 16px;
		border-radius: 50%;
		background: rgba(255, 255, 255, 0.85);
	}

	.settings-foot {
		font-size: 11px;
		color: #8e8e93;
		line-height: 1.4;
		padding: 0 6px;
	}

	.home-indicator {
		position: relative;
		z-index: 3;
		width: 104px;
		height: 4px;
		border-radius: 2px;
		background: rgba(255, 255, 255, 0.85);
		margin: 0 auto 7px;
	}

	/* Interactive Controls */
	.showcase-controls {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 8px;
	}

	.mode-pills {
		display: inline-flex;
		gap: 4px;
		padding: 4px;
		border-radius: 999px;
		background: var(--surface);
		border: 1px solid var(--hairline);
	}

	.mode-btn {
		border: none;
		border-radius: 999px;
		padding: 6px 14px;
		font-size: 13px;
		font-weight: 500;
		background: transparent;
		color: var(--fg-secondary);
		transition: background 140ms ease, color 140ms ease;
	}

	.mode-btn:hover {
		color: var(--fg);
	}

	.mode-btn.active {
		background: var(--surface-3);
		color: var(--fg);
	}

	.mode-btn.active.locked {
		background: var(--accent);
		color: var(--accent-ink);
		font-weight: 600;
	}

	.mode-caption {
		font-size: 12.5px;
		color: var(--fg-muted);
		font-weight: 500;
	}
</style>
