<script lang="ts">
	export type IconName = 'copy' | 'check' | 'alert' | 'info';

	let {
		name,
		size = 18,
		strokeWidth = 1.6
	}: {
		name: IconName;
		size?: number;
		strokeWidth?: number;
	} = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width={strokeWidth}
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if name === 'copy'}
		<rect x="9" y="9" width="11" height="11" rx="2" />
		<path d="M5 15H4C2.9 15 2 14.1 2 13V4C2 2.9 2.9 2 4 2H13C14.1 2 15 2.9 15 4V5" />
	{:else if name === 'check'}
		<path d="M5 12.5L9.5 17L19 7.5" />
	{:else if name === 'alert'}
		<circle cx="12" cy="12" r="9" />
		<path d="M12 8V12.5" />
		<path d="M12 16H12.01" />
	{:else if name === 'info'}
		<circle cx="12" cy="12" r="9" />
		<path d="M12 11V16" />
		<path d="M12 8H12.01" />
	{/if}
</svg>
