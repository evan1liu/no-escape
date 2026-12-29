<script lang="ts">
	export type IconName =
		| 'shield'
		| 'copy'
		| 'check'
		| 'apple'
		| 'cloud'
		| 'terminal'
		| 'monitor'
		| 'lock'
		| 'clock'
		| 'smartphone'
		| 'laptop'
		| 'alert'
		| 'info';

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
	{#if name === 'shield'}
		<path d="M12 2.75L19.5 6V11.8C19.5 16.55 16.25 20.55 12 22C7.75 20.55 4.5 16.55 4.5 11.8V6L12 2.75Z" />
		<path d="M9.2 12.2L11.1 14.1L15 10.2" />
	{:else if name === 'copy'}
		<rect x="9" y="9" width="11" height="11" rx="2" />
		<path d="M5 15H4C2.9 15 2 14.1 2 13V4C2 2.9 2.9 2 4 2H13C14.1 2 15 2.9 15 4V5" />
	{:else if name === 'check'}
		<path d="M5 12.5L9.5 17L19 7.5" />
	{:else if name === 'apple'}
		<rect x="5" y="2.5" width="14" height="19" rx="3" />
		<path d="M10.5 18.2H13.5" />
	{:else if name === 'cloud'}
		<path d="M7.5 18.5H17C19.5 18.5 21.5 16.5 21.5 14C21.5 11.7 19.8 9.8 17.5 9.5C16.8 6.6 14.2 4.5 11.2 4.5C7.8 4.5 5 7.2 4.9 10.6C3.3 11.3 2.5 12.8 2.5 14.5C2.5 16.7 4.3 18.5 6.5 18.5H7.5Z" />
	{:else if name === 'terminal'}
		<rect x="3" y="4" width="18" height="16" rx="2.5" />
		<path d="M7.5 9.5L10.5 12L7.5 14.5" />
		<path d="M13 14.5H16.5" />
	{:else if name === 'monitor'}
		<rect x="2.5" y="3.5" width="19" height="13" rx="2" />
		<path d="M8.5 20.5H15.5" />
		<path d="M12 16.5V20.5" />
	{:else if name === 'lock'}
		<rect x="4.5" y="10.5" width="15" height="10" rx="2.5" />
		<path d="M8 10.5V7.5C8 5.3 9.8 3.5 12 3.5C14.2 3.5 16 5.3 16 7.5V10.5" />
	{:else if name === 'clock'}
		<circle cx="12" cy="12" r="9" />
		<path d="M12 7.2V12L15.2 13.8" />
	{:else if name === 'smartphone'}
		<rect x="6" y="2.5" width="12" height="19" rx="2.5" />
		<path d="M10.5 18.2H13.5" />
	{:else if name === 'laptop'}
		<path d="M4.5 5.5C4.5 4.7 5.2 4 6 4H18C18.8 4 19.5 4.7 19.5 5.5V15.5H4.5V5.5Z" />
		<path d="M2 18.5H22" />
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
