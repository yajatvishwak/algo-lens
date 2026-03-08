<script lang="ts">
	let {
		index,
		total,
		isPlaying,
		speed,
		disabled,
		onPrev,
		onNext,
		onPlayPause,
		onSliderChange,
		onSpeedChange,
		onOverlayPressStart,
		onOverlayPressEnd
	}: {
		index: number;
		total: number;
		isPlaying: boolean;
		speed: number;
		disabled: boolean;
		onPrev: () => void;
		onNext: () => void;
		onPlayPause: () => void;
		onSliderChange: (index: number) => void;
		onSpeedChange: (speed: number) => void;
		onOverlayPressStart: () => void;
		onOverlayPressEnd: () => void;
	} = $props();
</script>

<section class="grid gap-3 rounded-xl border border-slate-700 bg-slate-900 p-3">
	<div class="flex flex-wrap items-center gap-2">
		<button
			type="button"
			onclick={onPrev}
			disabled={disabled || index <= 0}
			class="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-sm text-slate-100 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-70"
		>
			Prev
		</button>
		<button
			type="button"
			onclick={onPlayPause}
			disabled={disabled}
			class="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-sm text-slate-100 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-70"
		>
			{isPlaying ? 'Pause' : 'Play'}
		</button>
		<button
			type="button"
			onclick={onNext}
			disabled={disabled || index >= total - 1}
			class="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-sm text-slate-100 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-70"
		>
			Next
		</button>
		<button
			type="button"
			class="rounded-lg border border-amber-500/60 bg-amber-500/10 px-3 py-1.5 text-sm text-amber-200 hover:bg-amber-500/20 disabled:cursor-not-allowed disabled:opacity-70"
			disabled={disabled}
			onpointerdown={onOverlayPressStart}
			onpointerup={onOverlayPressEnd}
			onpointercancel={onOverlayPressEnd}
			onblur={onOverlayPressEnd}
		>
			Hold: Overlay
		</button>
	</div>

	<div class="flex flex-wrap items-center gap-x-4 gap-y-2">
		<label class="flex items-center gap-2 text-sm text-slate-300">
			Speed
			<select
				value={String(speed)}
				onchange={(event) => onSpeedChange(Number((event.currentTarget as HTMLSelectElement).value))}
				disabled={disabled}
				class="rounded-lg border border-slate-600 bg-slate-800 px-2 py-1 text-sm text-slate-100"
			>
				<option value="0.25">0.25x</option>
				<option value="0.5">0.5x</option>
				<option value="1">1x</option>
				<option value="1.5">1.5x</option>
				<option value="2">2x</option>
			</select>
		</label>

		<label class="flex flex-1 items-center gap-2 text-sm text-slate-300">
			<span class="shrink-0">Step {total ? index + 1 : 0}/{total}</span>
			<input
				type="range"
				min="0"
				max={Math.max(0, total - 1)}
				value={index}
				oninput={(event) => onSliderChange(Number((event.currentTarget as HTMLInputElement).value))}
				disabled={disabled}
				class="w-full accent-indigo-500"
			/>
		</label>
	</div>

	<p class="text-xs text-slate-500">
		<kbd class="rounded bg-slate-800 px-1 py-0.5">Left</kbd>/<kbd class="rounded bg-slate-800 px-1 py-0.5">Right</kbd>
		prev/next &middot; hold
		<kbd class="rounded bg-slate-800 px-1 py-0.5">H</kbd> value overlay
	</p>
</section>
