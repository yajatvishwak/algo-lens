<script lang="ts">
	import type { JsonValue } from '$lib/types/trace';
	import { inferArrayViews } from '$lib/utils/trace';

	let {
		locals,
		codeLine
	}: {
		locals: Record<string, JsonValue>;
		codeLine?: string;
	} = $props();

	const arrays = $derived(inferArrayViews(locals, codeLine || ''));
</script>

<article class="rounded-xl border border-slate-700 bg-slate-900 p-4">
	<h3 class="mb-3 text-base font-semibold">Array + Pointers</h3>
	{#if !arrays.length}
		<div class="rounded-lg border border-slate-700 bg-slate-950 p-3 text-sm text-slate-400">
			No array detected in locals for this step.
		</div>
	{:else}
		<div class="grid gap-3">
			{#each arrays as arrayModel}
				<section class="rounded-lg border border-slate-700 bg-slate-950 p-3">
					<div class="mb-2 text-xs text-slate-300">
						<span class="font-mono">{arrayModel.arrayName}</span>
						<span class="text-slate-500"> ({arrayModel.values.length} items)</span>
					</div>

					<div class="flex flex-wrap gap-2">
						{#each arrayModel.values as value, idx}
							<div
								class={`grid min-h-20 basis-16 flex-1 gap-1 rounded-lg border bg-slate-900 p-2 sm:basis-20 sm:max-w-24 ${
									arrayModel.pointers.some((p) => p.index === idx)
										? 'border-amber-300 ring-2 ring-amber-400/40'
										: 'border-slate-600'
								}`}
							>
								<div class="text-xs text-slate-400">[{idx}]</div>
								<div class="text-base font-bold text-slate-100 sm:text-lg">{String(value)}</div>
								<div class="flex flex-wrap gap-1">
									{#each arrayModel.pointers.filter((p) => p.index === idx) as pointer}
										<span class="rounded-full bg-indigo-500/70 px-1.5 py-0.5 text-xs text-indigo-100"
											>{pointer.name}={pointer.index}</span
										>
									{/each}
								</div>
							</div>
						{/each}
					</div>
				</section>
			{/each}
		</div>
	{/if}
</article>
