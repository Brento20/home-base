<script lang="ts">
	/** How full a savings pot is. The words beside it say the same, so it's only a picture. */
	let { part }: { part: number } = $props();
</script>

<span class="bar" aria-hidden="true"><span style:transform="scaleX({part})"></span></span>

<style>
	.bar {
		display: block;
		height: 8px;
		border-radius: var(--radius-pill);
		background: var(--colour-fill-strong);
		overflow: hidden;
	}

	.bar span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--colour-accent);
		transform-origin: left;
		transition: transform var(--duration-settle) var(--ease-out);
	}

	@media (prefers-reduced-motion: reduce) {
		.bar span {
			transition: none;
		}
	}
</style>
