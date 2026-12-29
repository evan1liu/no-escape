<script lang="ts">
	import BrandMark from './BrandMark.svelte';
</script>

<div class="arch-wrap">
	<div class="arch-flow" aria-label="Self-hosted Cloudflare architecture diagram">
		<!-- Node 1: Your Devices -->
		<div class="arch-node">
			<div class="node-icons">
				<span class="icon-chip" title="Apple">
					<img src="/icons/apple.svg" alt="Apple" width="19" height="19" />
				</span>
				<span class="icon-chip" title="Android">
					<img src="/icons/android.svg" alt="Android" width="19" height="19" />
				</span>
				<span class="icon-chip" title="Windows">
					<img src="/icons/windows.svg" alt="Windows" width="18" height="18" />
				</span>
			</div>
			<div class="node-title">Your Devices</div>
			<div class="node-sub">Mac · iPhone · Android · Windows</div>
		</div>

		<!-- Connector 1 -->
		<div class="arch-arrow" aria-hidden="true">
			<span class="arrow-label">MDM · DPC · Santa · DoH</span>
			<div class="arrow-line"></div>
		</div>

		<!-- Node 2: Your Cloudflare Worker & Gateway -->
		<div class="arch-node arch-node-core">
			<div class="node-icons">
				<span class="icon-chip" title="Cloudflare">
					<img src="/icons/cloudflare.svg" alt="Cloudflare" width="23" height="23" />
				</span>
				<BrandMark size={28} />
			</div>
			<div class="node-title">Your Cloudflare</div>
			<div class="node-sub">Worker + Gateway Free</div>
		</div>

		<!-- Connector 2 -->
		<div class="arch-arrow" aria-hidden="true">
			<span class="arrow-label">Private</span>
			<div class="arrow-line"></div>
		</div>

		<!-- Node 3: $0 / mo · 100% Private -->
		<div class="arch-node">
			<div class="node-price tabular">$0 / mo</div>
			<div class="node-title">100% Private</div>
			<div class="node-sub">423 Locked · Zero 3rd-party servers</div>
		</div>
	</div>

	<!-- Optional drand Timelock Strip -->
	<div class="drand-strip">
		<span class="icon-chip" title="drand Timelock">
			<img src="/icons/drand.svg" alt="drand" width="20" height="20" />
		</span>
		<div class="drand-copy">
			<span class="drand-badge">Optional</span>
			<strong>drand Quicknet Timelock</strong>
			<span>Cryptographically seals recovery keys until your target unlock date.</span>
		</div>
	</div>
</div>

<style>
	.arch-wrap {
		color-scheme: dark;
		width: 100%;
		display: flex;
		flex-direction: column;
		gap: 16px;
	}

	.arch-flow {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto minmax(0, 1.08fr) auto minmax(0, 1fr);
		align-items: stretch;
		gap: 14px;
		width: 100%;
	}

	.arch-node {
		background-color: var(--surface, #0d1118);
		border: 1px solid rgba(255, 255, 255, 0.11);
		box-shadow: 0 1px 0 rgba(255, 255, 255, 0.04) inset;
		border-radius: 18px;
		padding: 24px 22px;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		justify-content: center;
		gap: 8px;
		min-width: 0;
	}

	.arch-node-core {
		border-color: rgba(110, 168, 254, 0.36);
		background: linear-gradient(180deg, rgba(110, 168, 254, 0.09) 0%, var(--surface, #0d1118) 100%);
		background-color: var(--surface, #0d1118);
	}

	.node-icons {
		display: flex;
		align-items: center;
		gap: 10px;
		margin-bottom: 4px;
	}

	.icon-chip {
		width: 36px;
		height: 36px;
		border-radius: 10px;
		background-color: var(--surface-2, #121723);
		border: 1px solid var(--hairline, rgba(255, 255, 255, 0.08));
		display: inline-flex;
		align-items: center;
		justify-content: center;
		flex-shrink: 0;
	}

	.node-price {
		height: 36px;
		display: inline-flex;
		align-items: center;
		font-size: 24px;
		font-weight: 800;
		letter-spacing: -0.03em;
		color: var(--verified, #4ade80);
		margin-bottom: 4px;
	}

	.node-title {
		font-size: 16.5px;
		font-weight: 700;
		color: var(--fg, #f3f6fc);
		letter-spacing: -0.02em;
		line-height: 1.2;
	}

	.node-sub {
		font-size: 13px;
		color: var(--fg-secondary, #9aa6be);
		line-height: 1.4;
	}

	.arch-arrow {
		align-self: center;
		display: flex;
		flex-direction: column;
		align-items: center;
		gap: 6px;
		min-width: 78px;
	}

	.arrow-label {
		font-size: 11px;
		font-weight: 600;
		color: var(--fg-muted, #8793ac);
		white-space: nowrap;
	}

	.arrow-line {
		position: relative;
		width: 100%;
		height: 1.5px;
		background: rgba(243, 246, 252, 0.38);
	}

	.arrow-line::after {
		content: '';
		position: absolute;
		right: -1px;
		top: -3.5px;
		width: 7px;
		height: 7px;
		border-top: 1.5px solid rgba(243, 246, 252, 0.65);
		border-right: 1.5px solid rgba(243, 246, 252, 0.65);
		transform: rotate(45deg);
	}

	.drand-strip {
		display: flex;
		align-items: center;
		gap: 14px;
		padding: 16px 20px;
		border-radius: 16px;
		background-color: var(--surface, #0d1118);
		border: 1px dashed rgba(255, 255, 255, 0.18);
		text-align: left;
	}

	.drand-copy {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px 10px;
		font-size: 13.5px;
		color: var(--fg-secondary, #9aa6be);
		line-height: 1.4;
	}

	.drand-copy strong {
		color: var(--fg, #f3f6fc);
		font-weight: 600;
	}

	.drand-badge {
		font-size: 11px;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.04em;
		padding: 2px 8px;
		border-radius: 999px;
		background-color: var(--surface-2, #121723);
		border: 1px solid var(--hairline-strong, rgba(255, 255, 255, 0.16));
		color: var(--fg-secondary, #9aa6be);
	}

	@media (max-width: 880px) {
		.arch-flow {
			grid-template-columns: 1fr;
			gap: 8px;
		}

		.arch-node {
			padding: 18px 18px;
		}

		.arch-arrow {
			flex-direction: row;
			justify-content: center;
			gap: 10px;
			padding: 2px 0;
			min-width: 0;
		}

		.arrow-line {
			width: 1.5px;
			height: 20px;
		}

		.arrow-line::after {
			right: -3.2px;
			top: auto;
			bottom: -1px;
			transform: rotate(135deg);
		}

		.drand-strip {
			align-items: flex-start;
			padding: 14px 16px;
		}
	}
</style>
