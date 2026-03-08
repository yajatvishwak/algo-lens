import { derived, get, writable } from 'svelte/store';

import type { JsonValue, TraceLanguage, TraceStep } from '$lib/types/trace';
import {
	buildSourceLines,
	focusOnMainLogic,
	getEffectiveLocals,
	inferSourceLineOffset,
	normalizeTrace
} from '$lib/utils/trace';

export interface TraceState {
	trace: TraceStep[];
	result: JsonValue;
	sourceLines: string[];
	sourceLineOffset: number;
	index: number;
	isPlaying: boolean;
	speed: number;
	valueOverlayActive: boolean;
	status: string;
	errorMessage: string | null;
}

const initialState: TraceState = {
	trace: [],
	result: null,
	sourceLines: [],
	sourceLineOffset: 0,
	index: 0,
	isPlaying: false,
	speed: 1,
	valueOverlayActive: false,
	status: 'Submit code to generate an execution trace.',
	errorMessage: null
};

export function createTraceStore() {
	const state = writable<TraceState>(initialState);
	let timer: ReturnType<typeof setInterval> | null = null;

	function stopPlayback() {
		if (timer) {
			clearInterval(timer);
			timer = null;
		}
		state.update((s) => ({ ...s, isPlaying: false }));
	}

	function setSpeed(speed: number) {
		state.update((s) => ({ ...s, speed }));
	}

	function setValueOverlayActive(active: boolean) {
		state.update((s) => ({ ...s, valueOverlayActive: active }));
	}

	function setIndex(index: number) {
		state.update((s) => {
			const max = Math.max(s.trace.length - 1, 0);
			return { ...s, index: Math.max(0, Math.min(index, max)) };
		});
	}

	function stepBy(delta: number) {
		state.update((s) => {
			const target = s.index + delta;
			if (target < 0 || target >= s.trace.length) {
				return { ...s, isPlaying: false };
			}
			return { ...s, index: target };
		});
	}

	function playPause() {
		const snapshot = get(state);
		if (!snapshot || !snapshot.trace.length) return;

		if (snapshot.isPlaying) {
			stopPlayback();
			return;
		}

		state.update((s) => ({ ...s, isPlaying: true }));
		const interval = Math.max(150, Math.round(850 / (snapshot.speed || 1)));
		timer = setInterval(() => {
			let shouldStop = false;
			state.update((s) => {
				if (s.index >= s.trace.length - 1) {
					shouldStop = true;
					return { ...s, isPlaying: false };
				}
				return { ...s, index: s.index + 1 };
			});
			if (shouldStop) stopPlayback();
		}, interval);
	}

	function loadTrace(payload: {
		result: JsonValue;
		source: string;
		trace: TraceStep[];
		language?: TraceLanguage;
	}) {
		stopPlayback();
		const language = payload.language ?? 'python';
		const normalized = normalizeTrace(payload.trace, language);
		const focusedTrace = focusOnMainLogic(normalized, language);
		const sourceLines = buildSourceLines(payload.source, normalized);
		const sourceLineOffset = inferSourceLineOffset(sourceLines, normalized);
		state.set({
			...initialState,
			trace: focusedTrace,
			result: payload.result,
			sourceLines,
			sourceLineOffset,
			status: `Loaded ${focusedTrace.length} trace steps.`,
			errorMessage: null
		});
	}

	function setStatus(status: string) {
		state.update((s) => ({ ...s, status }));
	}

	function setError(errorMessage: string | null) {
		state.update((s) => ({ ...s, errorMessage }));
	}

	function reset() {
		stopPlayback();
		state.set(initialState);
	}

	const currentStep = derived(state, ($state) => $state.trace[$state.index] ?? null);
	const effectiveLocals = derived(state, ($state) => getEffectiveLocals($state.trace, $state.index));

	return {
		subscribe: state.subscribe,
		currentStep,
		effectiveLocals,
		setSpeed,
		setValueOverlayActive,
		setIndex,
		stepBy,
		playPause,
		stopPlayback,
		loadTrace,
		setStatus,
		setError,
		reset
	};
}
