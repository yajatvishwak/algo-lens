<script lang="ts">
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';

	import ArrayPointersPanel from '$lib/components/ArrayPointersPanel.svelte';
	import CodePanel from '$lib/components/CodePanel.svelte';
	import LocalsPanel from '$lib/components/LocalsPanel.svelte';
	import ReturnPanel from '$lib/components/ReturnPanel.svelte';
	import TraceControls from '$lib/components/TraceControls.svelte';
	import { createTraceStore } from '$lib/stores/trace';
	import type { TracePayload } from '$lib/types/trace';

	const TRACE_SESSION_KEY = 'algo-lens-trace-payload';
	const traceStore = createTraceStore();
	const currentStep = traceStore.currentStep;
	const effectiveLocals = traceStore.effectiveLocals;

	function isTypingTarget(target: EventTarget | null): boolean {
		if (!(target instanceof HTMLElement)) return false;
		const tag = target.tagName.toLowerCase();
		return (
			tag === 'input' ||
			tag === 'textarea' ||
			target.isContentEditable ||
			target.closest("[contenteditable='true']") !== null
		);
	}

	function handleKeyDown(event: KeyboardEvent) {
		if (isTypingTarget(event.target)) return;
		if (!$traceStore.trace.length) return;

		if (event.key === 'ArrowLeft') {
			event.preventDefault();
			traceStore.stepBy(-1);
			return;
		}
		if (event.key === 'ArrowRight') {
			event.preventDefault();
			traceStore.stepBy(1);
			return;
		}
		if (event.key.toLowerCase() === 'h') {
			event.preventDefault();
			traceStore.setValueOverlayActive(true);
		}
	}

	function handleKeyUp(event: KeyboardEvent) {
		if (event.key.toLowerCase() === 'h') {
			traceStore.setValueOverlayActive(false);
		}
	}

	onMount(() => {
		const savedPayload = sessionStorage.getItem(TRACE_SESSION_KEY);
		if (!savedPayload) {
			traceStore.setError('No trace found. Run code from the input page first.');
			traceStore.setStatus('Missing trace payload.');
			return;
		}

		try {
			const payload = JSON.parse(savedPayload) as TracePayload;
			if (payload.success && Array.isArray(payload.trace)) {
				traceStore.loadTrace(payload);
			} else {
				traceStore.setError('Trace payload is invalid. Please run the code again.');
			}
		} catch {
			traceStore.setError('Failed to read trace payload. Please run the code again.');
		}
	});

	$effect(() => {
		return () => traceStore.stopPlayback();
	});
</script>

<svelte:head>
	<title>Algo Lens - Trace Viewer</title>
</svelte:head>

<svelte:window
	onpointerup={() => traceStore.setValueOverlayActive(false)}
	onpointercancel={() => traceStore.setValueOverlayActive(false)}
	onkeydown={handleKeyDown}
	onkeyup={handleKeyUp}
/>

<main class="grid h-screen grid-rows-[auto_minmax(0,1fr)] gap-3 overflow-hidden p-3">
	<div class="flex items-center justify-between">
		<h1 class="text-lg font-semibold text-slate-100">Algo Lens Trace Viewer</h1>
		<button
			type="button"
			class="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-sm text-slate-100 hover:bg-slate-700"
			onclick={() => goto('/')}
		>
			Back to Input
		</button>
	</div>

	<div class="grid min-h-0 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
		<div class="flex min-h-0 flex-col gap-3 overflow-y-auto pt-0">
			<TraceControls
				index={$traceStore.index}
				total={$traceStore.trace.length}
				isPlaying={$traceStore.isPlaying}
				speed={$traceStore.speed}
				disabled={$traceStore.trace.length === 0}
				onPrev={() => traceStore.stepBy(-1)}
				onNext={() => traceStore.stepBy(1)}
				onPlayPause={() => traceStore.playPause()}
				onSliderChange={(index) => traceStore.setIndex(index)}
				onSpeedChange={(speed) => traceStore.setSpeed(speed)}
				onOverlayPressStart={() => traceStore.setValueOverlayActive(true)}
				onOverlayPressEnd={() => traceStore.setValueOverlayActive(false)}
			/>

			<CodePanel
				sourceLines={$traceStore.sourceLines}
				activeLine={$currentStep?.line ?? -1}
				sourceLineOffset={$traceStore.sourceLineOffset}
				valueOverlayActive={$traceStore.valueOverlayActive}
				locals={$effectiveLocals}
			/>

			<div class="grid gap-3 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
				<LocalsPanel locals={$effectiveLocals} />
				<ReturnPanel currentStep={$currentStep} result={$traceStore.result} />
			</div>
		</div>

		<div class="flex min-h-0 flex-col gap-3 overflow-y-auto pt-0">
			<article class="shrink-0 rounded-xl border border-slate-700 bg-slate-900 p-3">
				<div class="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-300">
					<div><strong>Function:</strong> {$currentStep?.function ?? '-'}</div>
					<div><strong>Event:</strong> {$currentStep?.event ?? '-'}</div>
					<div><strong>Line:</strong> {$currentStep?.line ?? '-'}</div>
				</div>
				{#if $traceStore.errorMessage}
					<p class="mt-2 text-xs text-rose-300">{$traceStore.errorMessage}</p>
				{/if}
			</article>

			<ArrayPointersPanel locals={$effectiveLocals} codeLine={$currentStep?.code ?? ''} />
		</div>
	</div>
</main>
