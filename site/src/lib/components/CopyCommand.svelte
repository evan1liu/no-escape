<script lang="ts">
	import Icon from './Icon.svelte';

	let {
		command,
		variant = 'inset',
		ariaLabel = 'Copy command'
	}: {
		command: string;
		variant?: 'hero' | 'inset';
		ariaLabel?: string;
	} = $props();

	let copied = $state(false);
	let resetTimer: ReturnType<typeof setTimeout> | undefined;

	async function handleCopy() {
		try {
			await navigator.clipboard.writeText(command);
		} catch {
			const textarea = document.createElement('textarea');
			textarea.value = command;
			textarea.setAttribute('readonly', '');
			textarea.style.position = 'fixed';
			textarea.style.opacity = '0';
			document.body.appendChild(textarea);
			textarea.select();
			document.execCommand('copy');
			document.body.removeChild(textarea);
		}
		copied = true;
		if (resetTimer) clearTimeout(resetTimer);
		resetTimer = setTimeout(() => {
			copied = false;
		}, 1800);
	}
</script>

<div class={['cmd-wrap', variant === 'hero' ? 'hero' : 'inset']}>
	<pre class="cmd-code"><span class="prompt" aria-hidden="true">$</span><code>{command}</code></pre>
	<button
		type="button"
		class={['copy-btn', { copied }]}
		onclick={handleCopy}
		aria-label={ariaLabel}
	>
		<Icon name={copied ? 'check' : 'copy'} size={14} />
		<span>{copied ? 'Copied' : 'Copy'}</span>
	</button>
</div>

<style>
	.cmd-wrap {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 10px;
		min-width: 0;
		text-align: left;
	}

	.cmd-wrap.hero {
		background: var(--surface);
		border: 1px solid var(--hairline);
		border-radius: 12px;
		padding: 6px 6px 6px 14px;
		width: fit-content;
		max-width: 100%;
	}

	.cmd-wrap.inset {
		background: var(--bg);
		border: none;
		border-radius: 10px;
		padding: 8px 8px 8px 14px;
		width: 100%;
	}

	.cmd-code {
		margin: 0;
		padding: 4px 0;
		font-family: var(--font-mono);
		font-size: 12.5px;
		line-height: 1.5;
		color: #dce5f4;
		overflow-x: auto;
		white-space: nowrap;
		scrollbar-width: none;
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
		flex: 1;
	}

	.cmd-wrap.hero .cmd-code {
		font-size: 11.75px;
	}

	.cmd-code::-webkit-scrollbar {
		display: none;
	}

	.cmd-code code {
		background: transparent;
		padding: 0;
		border-radius: 0;
		font-size: inherit;
		color: inherit;
		white-space: nowrap;
	}

	.prompt {
		color: var(--fg-muted);
		user-select: none;
		flex-shrink: 0;
	}

	.copy-btn {
		display: inline-flex;
		align-items: center;
		gap: 6px;
		flex-shrink: 0;
		border: none;
		border-radius: 6px;
		background: rgba(255, 255, 255, 0.08);
		color: var(--fg);
		font-size: 12.5px;
		font-weight: 500;
		padding: 7px 10px;
		cursor: pointer;
		transition: background 140ms ease, color 140ms ease;
	}

	.copy-btn:hover {
		background: rgba(255, 255, 255, 0.14);
	}

	.copy-btn.copied {
		background: var(--verified-soft);
		color: var(--verified);
	}

	@media (max-width: 640px) {
		.cmd-wrap.inset {
			flex-direction: column;
			align-items: stretch;
			gap: 8px;
			padding: 10px 10px 8px 12px;
		}

		.cmd-wrap.inset .cmd-code {
			white-space: pre-wrap;
			overflow-wrap: break-word;
			font-size: 12px;
			line-height: 1.55;
			align-items: flex-start;
		}

		.cmd-wrap.inset .cmd-code code {
			white-space: pre-wrap;
		}

		.cmd-wrap.inset .copy-btn {
			align-self: flex-end;
		}

		/* Compact 1-line hero CLI bar on mobile */
		.cmd-wrap.hero {
			width: 100%;
			padding: 5px 5px 5px 12px;
			gap: 8px;
		}

		.cmd-wrap.hero .cmd-code {
			font-size: 11.25px;
			mask-image: linear-gradient(90deg, #000 88%, transparent 100%);
			-webkit-mask-image: linear-gradient(90deg, #000 88%, transparent 100%);
		}

		.cmd-wrap.hero .copy-btn {
			padding: 6px 9px;
			font-size: 12px;
		}
	}
</style>
