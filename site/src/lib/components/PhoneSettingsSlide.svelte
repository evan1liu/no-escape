<script lang="ts">
	import { onMount } from 'svelte';

	type SettingsTab = 'mdm' | 'time';

	let tab = $state<SettingsTab>('mdm');

	onMount(() => {
		const params = new URLSearchParams(window.location.search);
		const forced = params.get('settings');
		if (forced === 'mdm' || forced === 'time') {
			tab = forced;
		}
	});
</script>

<div class="slide-split reverse">
	<!-- Authentic Unmodified Real iOS Dark Mode Settings Inside iPhone -->
	<div class="slide-stage settings-phone-stage" data-reveal>
		<div class="iphone-shell" aria-label="Authentic unmodified iOS Settings screen">
			<div class="side-btn silent" aria-hidden="true"></div>
			<div class="side-btn vol-up" aria-hidden="true"></div>
			<div class="side-btn vol-down" aria-hidden="true"></div>
			<div class="side-btn power" aria-hidden="true"></div>

			<div class="iphone-screen">
				<!-- Standard iOS Status Bar + Clean Black Dynamic Island -->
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

				{#if tab === 'mdm'}
					<!-- Unmodified iOS Dark Mode: Settings -> General -> VPN & Device Management -->
					<div class="ios-settings">
						<div class="ios-nav">
							<span class="ios-back">
								<svg width="8" height="13" viewBox="0 0 8 13" fill="none" aria-hidden="true">
									<path
										d="M6.8 1.2L1.5 6.5L6.8 11.8"
										stroke="currentColor"
										stroke-width="1.8"
										stroke-linecap="round"
										stroke-linejoin="round"
									/>
								</svg>
								<span>General</span>
							</span>
							<span class="ios-nav-title">VPN &amp; Device Management</span>
							<span class="ios-nav-pad" aria-hidden="true"></span>
						</div>

						<div class="ios-group">
							<div class="ios-row">
								<span class="ios-row-label">VPN</span>
								<span class="ios-row-val">Not Connected <span class="ios-chev">›</span></span>
							</div>
							<div class="ios-row">
								<span class="ios-row-label">DNS</span>
								<span class="ios-row-val">No Escape <span class="ios-chev">›</span></span>
							</div>
						</div>

						<div class="ios-group">
							<div class="ios-row">
								<span class="ios-row-disabled">Add VPN Configuration…</span>
							</div>
						</div>

						<div class="ios-section-hd">MOBILE DEVICE MANAGEMENT</div>
						<div class="ios-group">
							<div class="ios-row">
								<span class="ios-row-label">No Escape MDM</span>
								<span class="ios-row-val"><span class="ios-chev">›</span></span>
							</div>
						</div>

						<div class="ios-section-hd">CONFIGURATION PROFILE</div>
						<div class="ios-group">
							<div class="ios-row">
								<span class="ios-row-label">No Escape</span>
								<span class="ios-row-val">Verified <span class="ios-chev">›</span></span>
							</div>
						</div>
					</div>
				{:else}
					<!-- Unmodified iOS Dark Mode: Settings -> General -> Date & Time -->
					<div class="ios-settings">
						<div class="ios-nav">
							<span class="ios-back">
								<svg width="8" height="13" viewBox="0 0 8 13" fill="none" aria-hidden="true">
									<path
										d="M6.8 1.2L1.5 6.5L6.8 11.8"
										stroke="currentColor"
										stroke-width="1.8"
										stroke-linecap="round"
										stroke-linejoin="round"
									/>
								</svg>
								<span>General</span>
							</span>
							<span class="ios-nav-title">Date &amp; Time</span>
							<span class="ios-nav-pad" aria-hidden="true"></span>
						</div>

						<div class="ios-group">
							<div class="ios-row">
								<span class="ios-row-label">24-Hour Time</span>
								<span class="ios-switch off" aria-hidden="true">
									<span class="ios-knob"></span>
								</span>
							</div>
						</div>

						<div class="ios-group">
							<div class="ios-row">
								<span class="ios-row-disabled-label">Set Automatically</span>
								<span class="ios-switch on-dimmed" aria-hidden="true">
									<span class="ios-knob"></span>
								</span>
							</div>
							<div class="ios-row">
								<span class="ios-row-disabled-label">Time Zone</span>
								<span class="ios-row-disabled">Chicago</span>
							</div>
						</div>
					</div>
				{/if}

				<div class="home-indicator" aria-hidden="true"></div>
			</div>
		</div>
	</div>

	<!-- Explanatory Callouts Outside the Phone Frame -->
	<div class="slide-copy settings-copy" data-reveal>
		<div class="settings-intro">
			<h2 class="slide-title">Settings locked.</h2>
			<p class="slide-sub">
				Real iOS Supervised Mode removes escape hatches natively.
			</p>

			<div class="segmented-pill" role="tablist" aria-label="iOS Settings view">
				<button
					type="button"
					role="tab"
					aria-selected={tab === 'mdm'}
					class={['seg-btn', { active: tab === 'mdm' }]}
					onclick={() => (tab = 'mdm')}
				>
					VPN &amp; MDM
				</button>
				<button
					type="button"
					role="tab"
					aria-selected={tab === 'time'}
					class={['seg-btn', { active: tab === 'time' }]}
					onclick={() => (tab = 'time')}
				>
					Date &amp; Time
				</button>
			</div>
		</div>

		<ul class="callouts" aria-label="What stays locked outside the phone screen">
			<li class={['callout-row', { current: tab === 'mdm' }]}>
				<span class="callout-dot" aria-hidden="true"></span>
				<div>
					<strong>No Remove button</strong>
					<span>Supervised MDM profile cannot be deleted in Settings.</span>
				</div>
			</li>
			<li class={['callout-row', { current: tab === 'mdm' }]}>
				<span class="callout-dot" aria-hidden="true"></span>
				<div>
					<strong>DNS &amp; VPN sealed</strong>
					<span>Adding a VPN or disabling DoH is disabled by iOS.</span>
				</div>
			</li>
			<li class={['callout-row', { current: tab === 'time' }]}>
				<span class="callout-dot" aria-hidden="true"></span>
				<div>
					<strong>Clock tamper-proof</strong>
					<span>Set Automatically stays dimmed ON so timers cannot be spoofed.</span>
				</div>
			</li>
		</ul>
	</div>
</div>

<style>
	.segmented-pill {
		display: inline-flex;
		gap: 4px;
		padding: 4px;
		border-radius: 999px;
		background: var(--surface);
		border: 1px solid var(--hairline-strong);
		margin-top: 4px;
	}

	.seg-btn {
		border: none;
		border-radius: 999px;
		padding: 8px 16px;
		font-size: 13px;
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
		background: var(--fg);
		color: var(--bg);
	}

	/* Side Callouts (Always outside the iPhone screen) */
	.callouts {
		list-style: none;
		margin: 12px 0 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 12px;
		width: 100%;
		text-align: left;
	}

	.callout-row {
		display: grid;
		grid-template-columns: 8px minmax(0, 1fr);
		gap: 12px;
		align-items: start;
		padding: 12px 14px;
		border-radius: 12px;
		background: var(--surface);
		border: 1px solid var(--hairline);
		transition: border-color 180ms ease;
	}

	.callout-row.current {
		border-color: var(--hairline-strong);
	}

	.callout-dot {
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--fg-muted);
		margin-top: 7px;
		transition: background-color 180ms ease;
	}

	.callout-row.current .callout-dot {
		background: var(--fg);
	}

	.callout-row strong {
		display: block;
		font-size: 14px;
		font-weight: 600;
		color: var(--fg);
		line-height: 1.3;
	}

	.callout-row span {
		display: block;
		margin-top: 2px;
		font-size: 13px;
		color: var(--fg-secondary);
		line-height: 1.4;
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
		background: #000000;
		display: flex;
		flex-direction: column;
		box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.7) inset;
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

	/* 100% Authentic Unmodified iOS Dark Mode Settings UI */
	.ios-settings {
		flex: 1;
		display: flex;
		flex-direction: column;
		padding: 4px 14px 12px;
		background: #000000;
		font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', var(--font-sans);
	}

	.ios-nav {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) 10px;
		align-items: center;
		gap: 8px;
		padding: 4px 0 14px;
	}

	.ios-back {
		display: inline-flex;
		align-items: center;
		gap: 3px;
		font-size: 11.5px;
		color: #0a84ff;
		white-space: nowrap;
	}

	.ios-nav-title {
		font-size: 11px;
		font-weight: 600;
		color: #ffffff;
		text-align: center;
		white-space: nowrap;
	}

	.ios-nav-pad {
		width: 10px;
	}

	.ios-section-hd {
		font-size: 9.5px;
		font-weight: 400;
		letter-spacing: 0.03em;
		color: #8e8e93;
		padding: 12px 12px 5px;
	}

	.ios-group {
		background: #1c1c1e;
		border-radius: 10px;
		overflow: hidden;
		margin-bottom: 12px;
	}

	.ios-row {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 8px;
		min-height: 36px;
		padding: 0 12px;
		font-size: 12.5px;
	}

	.ios-row + .ios-row::before {
		content: '';
		position: absolute;
		top: 0;
		left: 12px;
		right: 0;
		height: 0.5px;
		background: #38383a;
	}

	.ios-row-label {
		color: #ffffff;
		font-weight: 400;
	}

	.ios-row-disabled-label {
		color: rgba(235, 235, 245, 0.45);
		font-weight: 400;
	}

	.ios-row-disabled {
		color: rgba(235, 235, 245, 0.34);
		font-weight: 400;
	}

	.ios-row-val {
		display: inline-flex;
		align-items: center;
		gap: 5px;
		color: #8e8e93;
		font-weight: 400;
	}

	.ios-chev {
		color: #545458;
		font-size: 15px;
		line-height: 1;
		margin-top: -1px;
	}

	/* Authentic iOS UISwitch (OFF + Disabled ON) */
	.ios-switch {
		width: 36px;
		height: 22px;
		border-radius: 11px;
		padding: 2px;
		display: inline-flex;
		align-items: center;
		flex-shrink: 0;
	}

	.ios-switch.off {
		background: #39393d;
		justify-content: flex-start;
	}

	.ios-switch.on-dimmed {
		background: rgba(48, 209, 88, 0.42);
		justify-content: flex-end;
	}

	.ios-knob {
		width: 18px;
		height: 18px;
		border-radius: 50%;
		background: #ffffff;
		box-shadow: 0 1px 3px rgba(0, 0, 0, 0.32);
	}

	.ios-switch.on-dimmed .ios-knob {
		background: rgba(255, 255, 255, 0.72);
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

	.settings-intro {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 12px;
		width: 100%;
	}

	@media (min-width: 960px) {
		.settings-intro {
			align-items: flex-start;
		}
	}

	@media (max-width: 959px) {
		.settings-copy {
			display: contents;
		}
		.settings-intro {
			order: 1;
		}
		.settings-phone-stage {
			order: 2;
		}
		.callouts {
			order: 3;
			margin-top: 0;
			max-width: 354px;
		}
	}

	@media (max-width: 640px) {
		.settings-intro {
			gap: 8px;
		}
		.segmented-pill {
			padding: 3px;
			margin-top: 0;
		}
		.seg-btn {
			padding: 6px 14px;
			font-size: 12.5px;
		}
		.iphone-shell {
			width: 234px;
			height: 422px;
			padding: 8px;
			border-radius: 40px;
		}
		.iphone-screen {
			border-radius: 32px;
		}
		.status-bar {
			padding: 10px 16px 6px;
		}
		.dynamic-island {
			width: 70px;
			height: 20px;
		}
		.ios-settings {
			padding: 2px 10px 6px;
		}
		.ios-nav {
			padding: 2px 0 8px;
			gap: 4px;
		}
		.ios-section-hd {
			font-size: 8.5px;
			padding: 6px 10px 3px;
		}
		.ios-group {
			margin-bottom: 8px;
			border-radius: 9px;
		}
		.ios-row {
			font-size: 11px;
			min-height: 30px;
			padding: 0 10px;
		}
		.ios-nav-title {
			font-size: 9.5px;
		}
		.ios-back {
			font-size: 10px;
		}
		.home-indicator {
			width: 88px;
			height: 3.5px;
			margin: 0 auto 5px;
		}
		.callouts {
			gap: 6px;
		}
		.callout-row {
			padding: 7px 11px;
			gap: 9px;
			border-radius: 10px;
		}
		.callout-dot {
			margin-top: 5px;
			width: 5px;
			height: 5px;
		}
		.callout-row strong {
			font-size: 12.5px;
			line-height: 1.25;
		}
		.callout-row span {
			margin-top: 1px;
			font-size: 11.5px;
			line-height: 1.3;
		}
	}
</style>
