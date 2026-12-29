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
			<h2 class="slide-title santa-title">Santa + macOS SIP</h2>
		</div>
		<p class="slide-sub santa-sub">
			Kernel-level app blocking on macOS that survives force&#8209;quit and <code>sudo</code>.
		</p>
	</div>

	<div class="santa-stage" data-reveal>
		<div class="santa-card" aria-label="Kernel app block preview">
			<div class="blocked-app-icon">
				<img src="/icons/discord.png" alt="Discord" width="52" height="52" />
				<span class="deny-dot" aria-hidden="true">×</span>
			</div>
			<div class="blocked-text">
				<span class="blocked-title">Discord blocked</span>
				<span class="blocked-sub">Execution denied by kernel</span>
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
		width: min(100%, 560px);
		margin-inline: auto;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: clamp(24px, 3.8svh, 34px);
		text-align: left;
	}

	.santa-head {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 14px;
		width: 100%;
	}

	.santa-title-row {
		display: flex;
		align-items: center;
		justify-content: flex-start;
		gap: clamp(12px, 1.6vw, 18px);
		flex-wrap: nowrap;
	}

	.santa-icon {
		width: clamp(38px, 4.4vw, 52px);
		height: clamp(38px, 4.4vw, 52px);
		border-radius: 13px;
		display: block;
		flex-shrink: 0;
		box-shadow: 0 10px 26px rgba(0, 0, 0, 0.48);
	}

	.santa-title {
		font-size: clamp(1.7rem, min(4.3vw, 6.2svh), 3.35rem);
		white-space: nowrap;
	}

	.santa-sub {
		text-align: left;
		text-wrap: balance;
		max-width: 39ch;
	}

	.santa-sub :global(code) {
		padding: 1px 5px;
		border: 1px solid rgba(255, 255, 255, 0.16);
		background: var(--surface-2);
		border-radius: 5px;
		margin-right: -1px;
	}

	.santa-stage {
		width: 100%;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 18px;
	}

	.santa-card {
		width: fit-content;
		max-width: 100%;
		padding: 18px 28px 18px 20px;
		border-radius: 18px;
		background: linear-gradient(180deg, rgba(255, 255, 255, 0.045) 0%, #131720 100%);
		border: 1px solid rgba(255, 255, 255, 0.11);
		box-shadow:
			0 28px 64px -20px rgba(0, 0, 0, 0.85),
			0 1px 0 rgba(255, 255, 255, 0.07) inset;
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
		border: 2px solid #131720;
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
		justify-content: flex-start;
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
		.santa-layout {
			gap: 20px;
		}
		.santa-head {
			gap: 10px;
		}
		.santa-title-row {
			gap: 10px;
		}
		.santa-icon {
			width: 36px;
			height: 36px;
			border-radius: 10px;
		}
		.santa-title {
			font-size: clamp(1.55rem, 6.8vw, 1.95rem);
		}
		.santa-sub {
			max-width: 34ch;
		}
		.santa-card {
			width: 100%;
			min-width: 0;
			padding: 15px 16px;
			gap: 14px;
			border-radius: 16px;
		}
		.blocked-app-icon {
			width: 46px;
			height: 46px;
		}
		.blocked-title {
			font-size: 16px;
		}
		.blocked-sub {
			font-size: 13px;
		}
		.sip-pill,
		.meta-chip {
			font-size: 12px;
			padding: 5px 11px;
		}
	}
</style>
