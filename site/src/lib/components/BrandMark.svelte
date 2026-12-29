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
	<rect
		x="0.5"
		y="0.5"
		width="31"
		height="31"
		rx="7.5"
		fill="#0d1118"
		stroke="#223552"
		stroke-width="1"
	/>
	<path
		d="M16 5.5L24.5 9.2V15.4C24.5 20.6 20.9 24.9 16 26.5C11.1 24.9 7.5 20.6 7.5 15.4V9.2L16 5.5Z"
		fill="#152236"
		stroke="#6ea8fe"
		stroke-width="2"
		stroke-linejoin="round"
	/>
	<path
		d="M12.5 12L19.5 19M19.5 12L12.5 19"
		stroke="#f3f6fc"
		stroke-width="2.2"
		stroke-linecap="round"
		stroke-linejoin="round"
	/>
</svg>
