<script lang="ts">
	let {
		sourceCode,
		callExpression,
		loading,
		status,
		errorMessage,
		onSourceChange,
		onCallExpressionChange,
		onRun
	}: {
		sourceCode: string;
		callExpression: string;
		loading: boolean;
		status: string;
		errorMessage: string | null;
		onSourceChange: (value: string) => void;
		onCallExpressionChange: (value: string) => void;
		onRun: () => void;
	} = $props();

	async function loadSourceFromFile(event: Event) {
		const input = event.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		onSourceChange(await file.text());
		input.value = '';
	}
</script>

<section class="rounded-xl border border-slate-700 bg-slate-900 p-4">
	<div class="mb-4">
		<h2 class="text-base font-semibold">Code Input</h2>
		<p class="mt-1 text-sm text-slate-300">
			Paste or upload Python code, then execute to render trace steps.
		</p>
	</div>

	<div class="grid gap-3">
		<label class="grid gap-1">
			<span class="text-sm text-slate-300">Python source code</span>
			<textarea
				rows="14"
				value={sourceCode}
				oninput={(event) => onSourceChange((event.currentTarget as HTMLTextAreaElement).value)}
				spellcheck="false"
				class="w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-indigo-400"
				placeholder="def add(a, b):&#10;    return a + b"
			></textarea>
		</label>

		<label class="grid gap-1">
			<span class="text-sm text-slate-300">Call expression (optional)</span>
			<input
				type="text"
				value={callExpression}
				oninput={(event) => onCallExpressionChange((event.currentTarget as HTMLInputElement).value)}
				class="w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 font-mono text-sm text-slate-100 outline-none focus:border-indigo-400"
				placeholder="add(2, 3)"
			/>
		</label>
	</div>

	<div class="mt-3 flex flex-wrap items-center gap-2">
		<button
			type="button"
			onclick={onRun}
			disabled={loading}
			class="rounded-lg border border-indigo-500 bg-indigo-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-70"
		>
			{loading ? 'Executing...' : 'Run Trace'}
		</button>
		<label
			class="relative cursor-pointer rounded-lg border border-slate-500 bg-slate-800 px-3 py-2 text-sm text-slate-100 hover:bg-slate-700"
		>
			<span>Upload .py/.txt</span>
			<input class="absolute inset-0 cursor-pointer opacity-0" type="file" accept=".py,.txt" onchange={loadSourceFromFile} />
		</label>
	</div>

	<p class="mt-3 text-sm text-slate-300">{status}</p>
	{#if errorMessage}
		<p class="mt-1 text-sm text-rose-300">{errorMessage}</p>
	{/if}
</section>
