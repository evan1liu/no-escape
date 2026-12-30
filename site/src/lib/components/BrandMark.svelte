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
	viewBox="0 0 128 128"
	fill="none"
	xmlns="http://www.w3.org/2000/svg"
	class={className}
	aria-hidden="true"
>
	<defs>
		<linearGradient id="m-plat" x1="12" y1="12" x2="96" y2="96" gradientUnits="userSpaceOnUse">
			<stop offset="0%" stop-color="#FAFAFA" />
			<stop offset="100%" stop-color="#D4D4D8" />
		</linearGradient>
		<linearGradient id="m-ti" x1="36" y1="36" x2="116" y2="116" gradientUnits="userSpaceOnUse">
			<stop offset="0%" stop-color="#A1A1AA" />
			<stop offset="100%" stop-color="#52525B" />
		</linearGradient>
		<linearGradient id="m-core" x1="43" y1="43" x2="85" y2="85" gradientUnits="userSpaceOnUse">
			<stop offset="0%" stop-color="#FAFAFA" />
			<stop offset="100%" stop-color="#E4E4E7" />
		</linearGradient>
	</defs>
	<!-- Top-left machined platinum monolith jaw (outer seam along /) -->
	<path d="M36 12 H92 L99 19 L83 35 H49 L35 49 V83 L19 99 L12 92 V36 Z" fill="url(#m-plat)" />
	<!-- Bottom-right machined titanium monolith jaw (outer seam along /) -->
	<path d="M109 29 L116 36 V92 L92 116 H36 L29 109 L45 93 H79 L93 79 V45 Z" fill="url(#m-ti)" />
	<!-- Central interlocking deadbolt core split cleanly along \ (cross-locked perpendicular to outer seam) -->
	<path d="M50.5 45.5 L53 43 H75 L85 53 V75 L82.5 77.5 Z" fill="url(#m-core)" />
	<path d="M45.5 50.5 L77.5 82.5 L75 85 H53 L43 75 V53 Z" fill="url(#m-core)" />
</svg>
