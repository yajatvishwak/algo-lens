<script lang="ts">
	import type { JsonValue } from '$lib/types/trace';

	let { locals }: { locals: Record<string, JsonValue> } = $props();

	function format(value: JsonValue): string {
		return typeof value === 'string' ? value : JSON.stringify(value);
	}
</script>

<article class="rounded-xl border border-slate-700 bg-slate-900 p-4">
	<h3 class="mb-3 text-base font-semibold">Variables</h3>
	{#if !Object.keys(locals).length}
		<div class="rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm text-slate-400">
			No locals for this step.
		</div>
	{:else}
		<div class="grid gap-2">
			{#each Object.entries(locals) as [key, value]}
				<div class="min-w-0">
					<div class="mb-0.5 font-mono text-xs text-slate-300">{key}</div>
					<div class="overflow-x-auto rounded-md border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-slate-200">
						<span class="whitespace-nowrap">{format(value)}</span>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</article>
