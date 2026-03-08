<script lang="ts">
	import type { JsonValue, TraceStep } from '$lib/types/trace';

	let {
		currentStep,
		result
	}: {
		currentStep: TraceStep | null;
		result: JsonValue;
	} = $props();

	function format(value: JsonValue): string {
		if (typeof value === 'string') return value;
		return JSON.stringify(value, null, 2);
	}

	const output = $derived.by(() => {
		if (!currentStep) return '-';
		if (currentStep.event === 'return' && currentStep.return !== undefined) return format(currentStep.return);
		return result !== null ? format(result) : '-';
	});
</script>

<article class="rounded-xl border border-slate-700 bg-slate-900 p-4">
	<h3 class="mb-3 text-base font-semibold">Return / Result</h3>
	<pre class="rounded-lg border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-slate-200 whitespace-pre-wrap">{output}</pre>
</article>
