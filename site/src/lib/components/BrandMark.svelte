<script lang="ts">
	let {
		size = 24,
		class: className = ''
	}: {
		size?: number;
		class?: string;
	} = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 32 32"
	fill="none"
	xmlns="http://www.w3.org/2000/svg"
	class={className}
	aria-hidden="true"
>
	<rect x="1" y="1" width="30" height="30" rx="7" fill="#F3F6FC" />
	<path
		d="M9.5 23.5V8.5H13.1L18.9 17.6V8.5H22.5V23.5H18.9L13.1 14.4V23.5H9.5Z"
		fill="#07090E"
	/>
</svg>
