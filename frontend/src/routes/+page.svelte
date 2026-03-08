<script lang="ts">
	import { goto } from '$app/navigation';

	import Uploader from '$lib/components/Uploader.svelte';
	import { runTrace } from '$lib/api/trace';
	import type { TraceLanguage } from '$lib/types/trace';

	const TRACE_SESSION_KEY = 'algo-lens-trace-payload';
	const DEFAULT_SAMPLES: Record<TraceLanguage, { source: string; call: string }> = {
		python: {
			source: `def minimum_cost_for_tickets(days: list[int], costs: list[int]) -> int:
    travel_days = set(days)
    last_day = days[-1]
    dp = [0] * (last_day + 1)

    for day in range(1, last_day + 1):
        if day not in travel_days:
            dp[day] = dp[day - 1]
        else:
            dp[day] = min(
                dp[day - 1] + costs[0],
                dp[max(0, day - 7)] + costs[1],
                dp[max(0, day - 30)] + costs[2]
            )
    return dp[last_day]
`,
			call: 'minimum_cost_for_tickets([1,4,6,7,8,20],[2,7,15])'
		},
		csharp: {
			source: `int MinimumCostForTickets(int[] days, int[] costs)
{
    var travelDays = new HashSet<int>(days);
    var lastDay = days[^1];
    var dp = new int[lastDay + 1];

    for (var day = 1; day <= lastDay; day++)
    {
        if (!travelDays.Contains(day))
        {
            dp[day] = dp[day - 1];
        }
        else
        {
            dp[day] = Math.Min(
                dp[day - 1] + costs[0],
                Math.Min(
                    dp[Math.Max(0, day - 7)] + costs[1],
                    dp[Math.Max(0, day - 30)] + costs[2]
                )
            );
        }
    }

    return dp[lastDay];
}
`,
			call: 'MinimumCostForTickets(new[] {1,4,6,7,8,20}, new[] {2,7,15})'
		}
	};

	let language = $state<TraceLanguage>('python');
	let sourceCode = $state(DEFAULT_SAMPLES.python.source);
	let callExpression = $state(DEFAULT_SAMPLES.python.call);
	let loading = $state(false);
	let status = $state('Submit code to generate a trace and open the viewer.');
	let errorMessage = $state<string | null>(null);

	function handleLanguageChange(nextLanguage: TraceLanguage) {
		language = nextLanguage;
		sourceCode = DEFAULT_SAMPLES[nextLanguage].source;
		callExpression = DEFAULT_SAMPLES[nextLanguage].call;
		errorMessage = null;
	}

	async function executeTrace() {
		if (!sourceCode.trim()) {
			errorMessage = 'Source code cannot be empty.';
			return;
		}

		loading = true;
		errorMessage = null;
		status = 'Executing code and preparing viewer...';
		try {
			const payload = await runTrace({
				language,
				source_code: sourceCode,
				call_expression: callExpression.trim() || null
			});
			sessionStorage.setItem(TRACE_SESSION_KEY, JSON.stringify(payload));
			await goto('/viewer');
		} catch (error) {
			errorMessage = (error as Error).message;
			status = 'Execution failed.';
		} finally {
			loading = false;
		}
	}
</script>

<svelte:head>
  <title>Algo Lens - Trace Viewer</title>
  <meta
    name="description"
    content="Execute Python or C# code and visualize line-by-line traces."
  />
</svelte:head>

<main class="mx-auto grid max-w-7xl gap-4 p-5">
	<header class="rounded-xl border border-slate-700 bg-slate-900 p-4">
		<h1 class="text-lg font-semibold">Algo Lens Trace Input</h1>
		<p class="mt-1 text-sm text-slate-300">
			Run code here, then inspect the playback in the dedicated viewer layout.
		</p>
	</header>

	<Uploader
		{language}
		{sourceCode}
		{callExpression}
		{loading}
		{status}
		{errorMessage}
		onLanguageChange={handleLanguageChange}
		onSourceChange={(value) => (sourceCode = value)}
		onCallExpressionChange={(value) => (callExpression = value)}
		onRun={executeTrace}
	/>
</main>
