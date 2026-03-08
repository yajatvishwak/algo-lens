<script lang="ts">
	import type { JsonValue } from '$lib/types/trace';
	import { substituteLineWithValues } from '$lib/utils/trace';

	let {
		sourceLines,
		activeLine,
		sourceLineOffset,
		valueOverlayActive,
		locals
	}: {
		sourceLines: string[];
		activeLine: number;
		sourceLineOffset: number;
		valueOverlayActive: boolean;
		locals: Record<string, JsonValue>;
	} = $props();

	const activeSourceLine = $derived(activeLine + sourceLineOffset);
</script>

<article class="rounded-xl border border-slate-700 bg-slate-900 p-4">
	<h3 class="mb-3 text-base font-semibold">Current Code</h3>
	{#if !sourceLines.length}
		<div class="rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm text-slate-400">
			No source loaded.
		</div>
	{:else}
		<div class="max-h-[65vh] overflow-auto rounded-lg border border-slate-700 bg-slate-950">
			{#each sourceLines as lineText, idx}
				{@const lineNo = idx + 1}
				<div class={lineNo === activeSourceLine ? 'flex bg-indigo-500/20' : 'flex hover:bg-slate-800/40'}>
					<span class="w-10 shrink-0 border-r border-slate-800 pr-2 pt-1 text-right font-mono text-xs text-slate-500"
						>{lineNo}</span
					>
					{#if valueOverlayActive}
						<span class="pl-2 pt-1 font-mono text-xs whitespace-pre text-slate-200"
							>{@html substituteLineWithValues(lineText, locals)}</span
						>
					{:else}
						<span class="pl-2 pt-1 font-mono text-xs whitespace-pre text-slate-200">{lineText || ' '}</span>
					{/if}
				</div>
			{/each}
		</div>
	{/if}
</article>
