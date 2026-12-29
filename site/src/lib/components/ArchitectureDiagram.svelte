<div
	class="arch-flow"
	role="region"
	aria-label="No Escape self-hosted architecture: your devices connect directly to your own Cloudflare Worker and Gateway for $0 per month with optional drand timelock"
>
	<!-- Node 1: Your Devices -->
	<div class="arch-node">
		<div class="node-icons">
			<span class="icon-chip" title="Apple Mac, iPhone, iPad">
				<img src="/icons/apple.svg" alt="Apple" width="19" height="19" />
			</span>
			<span class="icon-chip santa-chip" title="North Pole Security Santa">
				<img src="/icons/santa.png" alt="Santa" width="38" height="38" />
			</span>
			<span class="icon-chip" title="Windows">
				<img src="/icons/windows.svg" alt="Windows" width="17" height="17" />
			</span>
		</div>
		<div class="node-title">Your Devices</div>
		<div class="node-sub">Mac, iPhone, iPad, Windows</div>
	</div>

	<!-- Connector 1 -->
	<div class="arch-arrow" aria-hidden="true">
		<span class="arrow-label">MDM · Santa · DoH</span>
		<div class="arrow-line"></div>
	</div>

	<!-- Node 2: Your Cloudflare Worker & Gateway -->
	<div class="arch-node arch-node-core">
		<div class="node-icons">
			<span class="icon-chip" title="Cloudflare">
				<img src="/icons/cloudflare.svg" alt="Cloudflare" width="23" height="23" />
			</span>
			<span class="icon-chip" title="No Escape">
				<img src="/icons/no-escape.svg" alt="No Escape" width="22" height="22" />
			</span>
		</div>
		<div class="node-title">Your Cloudflare</div>
		<div class="node-sub">Worker + Gateway Free</div>
	</div>

	<!-- Connector 2 -->
	<div class="arch-arrow" aria-hidden="true">
		<span class="arrow-label">Private</span>
		<div class="arrow-line"></div>
	</div>

	<!-- Node 3: $0 / mo · Zero 3rd-Party Servers -->
	<div class="arch-node">
		<div class="node-price tabular">$0 / mo</div>
		<div class="node-title">Zero 3rd-Party Servers</div>
		<div class="node-sub">423 Locked · Your data</div>
	</div>

	<!-- Connector 3 (Optional) -->
	<div class="arch-arrow optional" aria-hidden="true">
		<span class="arrow-label">Optional</span>
		<div class="arrow-line dashed"></div>
	</div>

	<!-- Node 4: Optional drand Timelock -->
	<div class="arch-node arch-node-opt">
		<div class="node-icons">
			<span class="icon-chip" title="drand Timelock">
				<img src="/icons/drand.svg" alt="drand" width="22" height="22" />
			</span>
		</div>
		<div class="node-title">drand Timelock</div>
		<div class="node-sub">Seals recovery keys</div>
	</div>
</div>

<style>
	.arch-flow {
		display: grid;
		grid-template-columns: 1.05fr auto 1fr auto 1.05fr auto 0.9fr;
		align-items: stretch;
		gap: 10px;
		width: 100%;
	}

	.arch-node {
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 16px;
		padding: 20px 18px;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		justify-content: center;
		gap: 7px;
		min-width: 0;
	}

	.arch-node-core {
		border-color: rgba(110, 168, 254, 0.42);
		background: linear-gradient(180deg, rgba(110, 168, 254, 0.06) 0%, var(--surface) 100%);
	}

	.arch-node-opt {
		border-style: dashed;
		border-color: rgba(255, 255, 255, 0.16);
	}

	.node-icons {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 2px;
	}

	.icon-chip {
		width: 34px;
		height: 34px;
		border-radius: 9px;
		background: var(--surface-2);
		border: 1px solid var(--hairline);
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}

	.icon-chip.santa-chip {
		padding: 0;
		background: transparent;
		border: none;
	}

	.icon-chip.santa-chip img {
		width: 38px;
		height: 38px;
		display: block;
	}

	.node-price {
		height: 34px;
		display: inline-flex;
		align-items: center;
		font-size: 22px;
		font-weight: 700;
		letter-spacing: -0.03em;
		color: var(--verified);
		margin-bottom: 2px;
	}

	.node-title {
		font-size: 15px;
		font-weight: 600;
		color: var(--fg);
		letter-spacing: -0.02em;
		line-height: 1.25;
		white-space: nowrap;
	}

	.node-sub {
		font-size: 12.5px;
		color: var(--fg-secondary);
		line-height: 1.35;
	}

	.arch-arrow {
		align-self: center;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		min-width: 50px;
	}

	.arrow-label {
		font-size: 11px;
		font-weight: 500;
		color: var(--fg-muted);
		white-space: nowrap;
	}

	.arrow-line {
		position: relative;
		width: 100%;
		height: 1.5px;
		background: var(--accent);
		opacity: 0.7;
	}

	.arrow-line::after {
		content: '';
		position: absolute;
		right: -1px;
		top: -3.5px;
		width: 7px;
		height: 7px;
		border-top: 1.5px solid var(--accent);
		border-right: 1.5px solid var(--accent);
		transform: rotate(45deg);
	}

	.arrow-line.dashed {
		background: transparent;
		border-top: 1.5px dashed var(--fg-muted);
		opacity: 0.65;
	}

	.arrow-line.dashed::after {
		border-color: var(--fg-muted);
		top: -4.5px;
	}

	@media (max-width: 980px) {
		.arch-flow {
			grid-template-columns: 1fr;
			gap: 8px;
		}

		.arch-node {
			padding: 18px 20px;
		}

		.node-title {
			white-space: normal;
		}

		.arch-arrow {
			flex-direction: row;
			justify-content: center;
			gap: 10px;
			padding: 4px 0;
		}

		.arrow-line {
			width: 1.5px;
			height: 22px;
		}

		.arrow-line::after {
			right: -3.2px;
			top: auto;
			bottom: -1px;
			transform: rotate(135deg);
		}

		.arrow-line.dashed {
			border-top: none;
			border-left: 1.5px dashed var(--fg-muted);
		}

		.arrow-line.dashed::after {
			top: auto;
			right: -3.2px;
			bottom: -1px;
		}
	}
</style>
