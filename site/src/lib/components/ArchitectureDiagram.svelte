<div class="diagram-shell" role="img" aria-label="No Escape architecture diagram connecting your devices to Cloudflare Gateway Free, your private Cloudflare Worker, and optional Stage 2 drand Quicknet timelock">
	<!-- Desktop horizontal architecture diagram -->
	<svg
		class="diagram-desktop"
		viewBox="0 0 992 314"
		fill="none"
		xmlns="http://www.w3.org/2000/svg"
	>
		<defs>
			<marker
				id="arrow-accent"
				viewBox="0 0 10 10"
				refX="8.5"
				refY="5"
				markerWidth="7"
				markerHeight="7"
				orient="auto-start-reverse"
			>
				<path d="M1 1.5L8.5 5L1 8.5" stroke="#6ea8fe" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none" />
			</marker>
			<marker
				id="arrow-muted"
				viewBox="0 0 10 10"
				refX="8.5"
				refY="5"
				markerWidth="7"
				markerHeight="7"
				orient="auto-start-reverse"
			>
				<path d="M1 1.5L8.5 5L1 8.5" stroke="#7f8ca4" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none" />
			</marker>
		</defs>

		<!-- Connectors -->
		<!-- Devices -> Gateway Free -->
		<path
			d="M236 122H292V74H352"
			stroke="#6ea8fe"
			stroke-width="1.5"
			stroke-linecap="round"
			stroke-linejoin="round"
			marker-end="url(#arrow-accent)"
		/>
		<text x="294" y="62" text-anchor="middle" fill="#a2aec4" font-size="12" font-weight="500">Encrypted DoH</text>

		<!-- Devices -> Cloudflare Worker -->
		<path
			d="M236 186H292V238H352"
			stroke="#6ea8fe"
			stroke-width="1.5"
			stroke-linecap="round"
			stroke-linejoin="round"
			marker-end="url(#arrow-accent)"
		/>
		<text x="294" y="258" text-anchor="middle" fill="#a2aec4" font-size="12" font-weight="500">MDM + Santa</text>

		<!-- Worker -> Gateway Free (1-min Cron sync) -->
		<path
			d="M502 178V136"
			stroke="#6ea8fe"
			stroke-width="1.5"
			stroke-linecap="round"
			marker-end="url(#arrow-accent)"
		/>
		<text x="514" y="161" fill="#a2aec4" font-size="12" font-weight="500">1-min Cron API sync</text>

		<!-- Worker -> Optional Stage 2 drand Timelock -->
		<path
			d="M652 238H748"
			stroke="#7f8ca4"
			stroke-width="1.5"
			stroke-dasharray="4 4"
			stroke-linecap="round"
			marker-end="url(#arrow-muted)"
		/>
		<text x="700" y="226" text-anchor="middle" fill="#7f8ca4" font-size="12" font-weight="500">Optional</text>

		<!-- Node 1: Your Devices -->
		<rect x="4" y="80" width="232" height="148" rx="14" fill="#0d1118" stroke="rgba(255,255,255,0.1)" stroke-width="1" />
		<text x="26" y="118" fill="#eef2f8" font-size="15.5" font-weight="600">Your Devices</text>
		<text x="26" y="146" fill="#a2aec4" font-size="13">Mac, iPhone, iPad, Windows</text>
		<text x="26" y="176" fill="#7f8ca4" font-size="12.5">Supervised MDM, Santa SIP,</text>
		<text x="26" y="196" fill="#7f8ca4" font-size="12.5">HKLM policy, Encrypted DoH</text>

		<!-- Node 2: Cloudflare Gateway Free -->
		<rect x="356" y="16" width="296" height="114" rx="14" fill="#0d1118" stroke="rgba(255,255,255,0.1)" stroke-width="1" />
		<text x="378" y="52" fill="#eef2f8" font-size="15.5" font-weight="600">Cloudflare Gateway Free</text>
		<text x="378" y="79" fill="#a2aec4" font-size="13">Unlimited Encrypted DoH DNS</text>
		<text x="378" y="103" fill="#7f8ca4" font-size="12.5">Zero 100k/day cap + Adult Themes filter</text>

		<!-- Node 3: Your Cloudflare Worker -->
		<rect x="356" y="178" width="296" height="120" rx="14" fill="#0d1118" stroke="rgba(110,168,254,0.38)" stroke-width="1" />
		<text x="378" y="214" fill="#eef2f8" font-size="15.5" font-weight="600">Your Cloudflare Worker</text>
		<text x="378" y="241" fill="#a2aec4" font-size="13">Dashboard, Apple MDM, Santa Sync</text>
		<text x="378" y="265" fill="#7f8ca4" font-size="12.5">D1 SQLite, R2 CRX3, mTLS APNs ($0)</text>

		<!-- Node 4: Optional Stage 2 drand Timelock -->
		<rect x="752" y="178" width="236" height="120" rx="14" fill="#0d1118" stroke="rgba(255,255,255,0.14)" stroke-width="1" stroke-dasharray="5 4" />
		<text x="774" y="214" fill="#eef2f8" font-size="15.5" font-weight="600">drand Timelock</text>
		<text x="774" y="241" fill="#a2aec4" font-size="13">Optional Stage 2 Quicknet</text>
		<text x="774" y="265" fill="#7f8ca4" font-size="12.5">Recovery keys in .tlock.age</text>
	</svg>

	<!-- Mobile vertical architecture diagram -->
	<svg
		class="diagram-mobile"
		viewBox="0 0 352 544"
		fill="none"
		xmlns="http://www.w3.org/2000/svg"
	>
		<defs>
			<marker
				id="arrow-accent-m"
				viewBox="0 0 10 10"
				refX="8.5"
				refY="5"
				markerWidth="7"
				markerHeight="7"
				orient="auto-start-reverse"
			>
				<path d="M1 1.5L8.5 5L1 8.5" stroke="#6ea8fe" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none" />
			</marker>
			<marker
				id="arrow-muted-m"
				viewBox="0 0 10 10"
				refX="8.5"
				refY="5"
				markerWidth="7"
				markerHeight="7"
				orient="auto-start-reverse"
			>
				<path d="M1 1.5L8.5 5L1 8.5" stroke="#7f8ca4" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" fill="none" />
			</marker>
		</defs>

		<!-- Node 1: Your Devices -->
		<rect x="4" y="4" width="344" height="96" rx="14" fill="#0d1118" stroke="rgba(255,255,255,0.1)" stroke-width="1" />
		<text x="24" y="38" fill="#eef2f8" font-size="16" font-weight="600">Your Devices</text>
		<text x="24" y="62" fill="#a2aec4" font-size="13.5">Mac, iPhone, iPad, Windows</text>
		<text x="24" y="83" fill="#7f8ca4" font-size="12.5">MDM, Santa SIP, HKLM, Encrypted DoH</text>

		<!-- Connector 1 -> 2 -->
		<path d="M176 100V142" stroke="#6ea8fe" stroke-width="1.5" stroke-linecap="round" marker-end="url(#arrow-accent-m)" />
		<text x="190" y="126" fill="#a2aec4" font-size="12.5" font-weight="500">Encrypted DoH</text>

		<!-- Node 2: Cloudflare Gateway Free -->
		<rect x="4" y="148" width="344" height="96" rx="14" fill="#0d1118" stroke="rgba(255,255,255,0.1)" stroke-width="1" />
		<text x="24" y="182" fill="#eef2f8" font-size="16" font-weight="600">Cloudflare Gateway Free</text>
		<text x="24" y="206" fill="#a2aec4" font-size="13.5">Unlimited Encrypted DoH DNS</text>
		<text x="24" y="227" fill="#7f8ca4" font-size="12.5">Built-in Adult Themes filter ($0)</text>

		<!-- Connector 2 <-> 3 -->
		<path d="M176 292V250" stroke="#6ea8fe" stroke-width="1.5" stroke-linecap="round" marker-end="url(#arrow-accent-m)" />
		<text x="190" y="275" fill="#a2aec4" font-size="12.5" font-weight="500">1-min Cron sync + MDM</text>

		<!-- Node 3: Your Cloudflare Worker -->
		<rect x="4" y="294" width="344" height="100" rx="14" fill="#0d1118" stroke="rgba(110,168,254,0.38)" stroke-width="1" />
		<text x="24" y="328" fill="#eef2f8" font-size="16" font-weight="600">Your Cloudflare Worker</text>
		<text x="24" y="352" fill="#a2aec4" font-size="13.5">Dashboard, Apple MDM, Santa Sync</text>
		<text x="24" y="373" fill="#7f8ca4" font-size="12.5">D1 SQLite, R2 CRX3, mTLS APNs ($0)</text>

		<!-- Connector 3 -> 4 -->
		<path d="M176 394V436" stroke="#7f8ca4" stroke-width="1.5" stroke-dasharray="4 4" stroke-linecap="round" marker-end="url(#arrow-muted-m)" />
		<text x="190" y="420" fill="#7f8ca4" font-size="12.5" font-weight="500">Optional Stage 2</text>

		<!-- Node 4: drand Quicknet Timelock -->
		<rect x="4" y="442" width="344" height="96" rx="14" fill="#0d1118" stroke="rgba(255,255,255,0.14)" stroke-width="1" stroke-dasharray="5 4" />
		<text x="24" y="476" fill="#eef2f8" font-size="16" font-weight="600">drand Quicknet Timelock</text>
		<text x="24" y="500" fill="#a2aec4" font-size="13.5">Seals recovery keys in .tlock.age</text>
		<text x="24" y="521" fill="#7f8ca4" font-size="12.5">Cryptographically locked until target date</text>
	</svg>
</div>

<style>
	.diagram-shell {
		width: 100%;
		margin: 0;
	}

	.diagram-desktop {
		display: block;
		width: 100%;
		height: auto;
	}

	.diagram-mobile {
		display: none;
		width: 100%;
		height: auto;
	}

	@media (max-width: 720px) {
		.diagram-desktop {
			display: none;
		}

		.diagram-mobile {
			display: block;
		}
	}
</style>
