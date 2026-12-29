<div class="santa-layout">
	<div class="santa-head" data-reveal>
		<div class="santa-title-row">
			<img
				src="/icons/santa.png"
				alt="North Pole Security Santa"
				class="santa-icon"
				width="52"
				height="52"
			/>
			<h2 class="slide-title">Santa + macOS SIP</h2>
		</div>
		<p class="slide-sub">
			Kernel-level app blocking on macOS that survives force-quit and <code>sudo</code>.
		</p>
	</div>

	<div class="santa-stage" data-reveal>
		<div class="santa-card" aria-label="Kernel app block preview">
			<div class="blocked-row">
				<div class="blocked-app-icon">
					<img src="/icons/discord.png" alt="Discord" width="52" height="52" />
					<span class="deny-dot" aria-hidden="true">×</span>
				</div>
				<div class="blocked-text">
					<span class="blocked-title">Discord blocked</span>
					<span class="blocked-sub">Execution denied by kernel</span>
				</div>
			</div>
		</div>

		<div class="santa-meta">
			<span class="sip-pill">SIP Protected</span>
			<span class="meta-chip">Unkillable with sudo</span>
			<span class="meta-chip">Zero wipe · ~10 min</span>
		</div>
	</div>
</div>

<style>
	.santa-layout {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: clamp(26px, 4.2svh, 42px);
		width: 100%;
		text-align: center;
	}

	.santa-head {
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 14px;
	}

	.santa-title-row {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		gap: clamp(12px, 1.8vw, 18px);
		flex-wrap: wrap;
	}

	.santa-icon {
		width: clamp(40px, 4.6vw, 54px);
		height: clamp(40px, 4.6vw, 54px);
		border-radius: 13px;
		display: block;
		flex-shrink: 0;
		box-shadow: 0 10px 26px rgba(0, 0, 0, 0.48);
	}

	.santa-stage {
		width: 100%;
		max-width: 460px;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 18px;
	}

	.santa-card {
		width: 100%;
		padding: clamp(20px, 3vw, 26px);
		border-radius: 22px;
		background: #161920;
		border: 1px solid rgba(255, 255, 255, 0.1);
		box-shadow:
			0 32px 72px -24px rgba(0, 0, 0, 0.85),
			0 1px 0 rgba(255, 255, 255, 0.06) inset;
	}

	.blocked-row {
		width: 100%;
		padding: 16px 18px;
		border-radius: 14px;
		background: rgba(255, 255, 255, 0.04);
		border: 1px solid rgba(255, 255, 255, 0.08);
		display: flex;
		align-items: center;
		gap: 16px;
		text-align: left;
	}

	.blocked-app-icon {
		position: relative;
		width: 52px;
		height: 52px;
		flex-shrink: 0;
	}

	.blocked-app-icon img {
		width: 100%;
		height: 100%;
		border-radius: 13px;
		display: block;
	}

	.deny-dot {
		position: absolute;
		right: -4px;
		bottom: -4px;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		background: #ef4444;
		color: #ffffff;
		font-size: 13px;
		font-weight: 700;
		line-height: 1;
		display: inline-flex;
		align-items: center;
		justify-content: center;
		border: 2px solid #161920;
	}

	.blocked-text {
		display: flex;
		flex-direction: column;
		gap: 3px;
		min-width: 0;
	}

	.blocked-title {
		font-size: 17px;
		font-weight: 700;
		letter-spacing: -0.02em;
		color: #f3f6fc;
		line-height: 1.2;
	}

	.blocked-sub {
		font-size: 13.5px;
		color: #9aa6be;
		line-height: 1.3;
	}

	.santa-meta {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: center;
		gap: 8px;
	}

	.sip-pill {
		display: inline-flex;
		align-items: center;
		padding: 6px 13px;
		border-radius: 999px;
		font-size: 12.5px;
		font-weight: 600;
		color: #fca5a5;
		background: rgba(248, 113, 113, 0.1);
		border: 1px solid rgba(248, 113, 113, 0.28);
	}

	.meta-chip {
		display: inline-flex;
		align-items: center;
		padding: 6px 13px;
		border-radius: 999px;
		font-size: 12.5px;
		font-weight: 500;
		color: var(--fg-secondary);
		background: var(--surface);
		border: 1px solid var(--hairline);
	}

	@media (max-width: 640px) {
		.santa-title-row {
			gap: 10px;
		}
		.santa-icon {
			width: 36px;
			height: 36px;
			border-radius: 10px;
		}
		.santa-card {
			padding: 16px;
		}
		.blocked-row {
			padding: 14px;
			gap: 14px;
		}
		.blocked-app-icon {
			width: 46px;
			height: 46px;
		}
	}
</style>
