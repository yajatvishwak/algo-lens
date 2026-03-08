import type { JsonValue, TraceLanguage, TraceStep } from '$lib/types/trace';

export interface ArrayPointer {
	name: string;
	index: number;
}

export interface ArrayViewModel {
	arrayName: string;
	values: JsonValue[];
	pointers: ArrayPointer[];
}

export function parseLocalValue(value: JsonValue, language: TraceLanguage = 'python'): JsonValue {
	if (typeof value !== 'string') {
		return value;
	}

	const trimmed = value.trim();
	if (/^-?\d+$/.test(trimmed)) return Number(trimmed);
	if (/^-?\d+\.\d+$/.test(trimmed)) return Number(trimmed);
	if (trimmed === 'True' || trimmed === 'true') return true;
	if (trimmed === 'False' || trimmed === 'false') return false;
	if (trimmed === 'None' || trimmed === 'null') return null;
	if (language === 'csharp' && (trimmed.endsWith('f') || trimmed.endsWith('d'))) {
		const numeric = trimmed.slice(0, -1);
		if (/^-?\d+(\.\d+)?$/.test(numeric)) return Number(numeric);
	}

	if (
		(trimmed.startsWith('[') && trimmed.endsWith(']')) ||
		(trimmed.startsWith('{') && trimmed.endsWith('}')) ||
		(trimmed.startsWith('(') && trimmed.endsWith(')'))
	) {
		try {
			const normalizedTuple = trimmed.startsWith('(') ? `[${trimmed.slice(1, -1)}]` : trimmed;
			return JSON.parse(normalizedTuple) as JsonValue;
		} catch {
			return value;
		}
	}
	return value;
}

export function normalizeTrace(
	rawTrace: TraceStep[],
	language: TraceLanguage = 'python'
): TraceStep[] {
	return rawTrace.map((step) => {
		const locals = step.locals || {};
		const normalizedLocals: Record<string, JsonValue> = {};
		for (const [name, value] of Object.entries(locals)) {
			normalizedLocals[name] = parseLocalValue(value as JsonValue, language);
		}
		return { ...step, locals: normalizedLocals };
	});
}

function detectMainFunction(trace: TraceStep[]): string | null {
	const counts = new Map<string, number>();
	for (const step of trace) {
		const fn = step.function;
		if (!fn || fn === '<module>' || fn === '<lambda>') continue;
		const weight = step.event === 'line' ? 2 : 1;
		counts.set(fn, (counts.get(fn) || 0) + weight);
	}

	let bestFn: string | null = null;
	let bestScore = -1;
	for (const [fn, score] of counts.entries()) {
		if (score > bestScore) {
			bestFn = fn;
			bestScore = score;
		}
	}
	return bestFn;
}

function isLogicLine(code: string, language: TraceLanguage): boolean {
	const line = (code || '').trim();
	if (language === 'csharp') {
		return /^(while|for|foreach|if|else if|switch|return|try)\b/.test(line);
	}
	return /^(while|for|if|elif|return|try|match)\b/.test(line);
}

export function focusOnMainLogic(
	trace: TraceStep[],
	language: TraceLanguage = 'python'
): TraceStep[] {
	if (!trace.length) return trace;
	const mainFunction = detectMainFunction(trace);
	if (!mainFunction) return trace;

	const mainTrace = trace.filter((step) => step.function === mainFunction);
	if (!mainTrace.length) return trace;

	const firstLogicIndex = mainTrace.findIndex(
		(step) => step.event === 'line' && isLogicLine(step.code, language)
	);
	if (firstLogicIndex <= 0) return mainTrace;
	return mainTrace.slice(firstLogicIndex);
}

export function buildSourceLines(source: string | null | undefined, trace: TraceStep[]): string[] {
	if (source && source.length) {
		return source.replace(/\r\n/g, '\n').split('\n');
	}
	const byLine = new Map<number, string>();
	let maxLine = 0;
	for (const step of trace) {
		const line = Number(step.line);
		if (!Number.isInteger(line) || line <= 0) continue;
		if (!byLine.has(line) && typeof step.code === 'string') byLine.set(line, step.code);
		maxLine = Math.max(maxLine, line);
	}
	return Array.from({ length: maxLine }, (_, idx) => byLine.get(idx + 1) ?? '');
}

export function inferSourceLineOffset(sourceLines: string[], trace: TraceStep[]): number {
	if (!sourceLines.length || !trace.length) return 0;
	const candidates = [-3, -2, -1, 0, 1, 2, 3];
	let bestOffset = 0;
	let bestScore = -1;
	const sample = trace
		.filter((step) => step.event === 'line' && step.code?.trim())
		.slice(0, 30);

	for (const offset of candidates) {
		let score = 0;
		for (const step of sample) {
			const sourceIdx = Number(step.line) + offset - 1;
			if (sourceIdx < 0 || sourceIdx >= sourceLines.length) continue;
			if ((sourceLines[sourceIdx] || '').trim() === step.code.trim()) score += 1;
		}
		if (score > bestScore) {
			bestScore = score;
			bestOffset = offset;
		}
	}
	return bestOffset;
}

export function getEffectiveLocals(trace: TraceStep[], index: number): Record<string, JsonValue> {
	const current = trace[index];
	if (!current) return {};
	const currentLocals = current.locals || {};
	if (current.event !== 'line') return currentLocals;
	const next = trace[index + 1];
	if (!next) return currentLocals;
	if (next.function === current.function && next.locals) return next.locals;
	return currentLocals;
}

export function findPrimaryArray(locals: Record<string, JsonValue>): { name: string | null; values: JsonValue[] } {
	const entries = Object.entries(locals).filter(([, value]) => Array.isArray(value));
	if (!entries.length) return { name: null, values: [] };
	const preferred = entries.find(([name]) => ['arr', 'nums', 'array'].includes(name));
	const [name, values] = preferred || entries[0];
	return { name, values: values as JsonValue[] };
}

function pointerNameScore(name: string): number {
	const lower = name.toLowerCase();
	if (/(ptr|idx|index|cursor|pos|pointer)/.test(lower)) return 3;
	if (/^(left|right|low|high|lo|hi|start|end|mid|pivot)$/.test(lower)) return 2;
	if (/^p\d+$/.test(lower)) return 2;
	if (/^[a-z]\d*$/.test(lower)) return 1;
	return 0;
}

function parseArrayIndexUsages(codeLine: string): Map<string, Set<string>> {
	const usage = new Map<string, Set<string>>();
	if (!codeLine.trim()) return usage;

	const regex = /\b([A-Za-z_][A-Za-z0-9_]*)\s*\[\s*([A-Za-z_][A-Za-z0-9_]*|-?\d+)\s*\]/g;
	for (const match of codeLine.matchAll(regex)) {
		const arrayName = match[1];
		const indexToken = match[2];
		if (!usage.has(indexToken)) usage.set(indexToken, new Set<string>());
		usage.get(indexToken)?.add(arrayName);
	}
	return usage;
}

function getIntegerLocals(locals: Record<string, JsonValue>): Array<[string, number]> {
	return Object.entries(locals)
		.filter(([, value]) => Number.isInteger(value))
		.map(([name, value]) => [name, value as number]);
}

export function inferArrayViews(
	locals: Record<string, JsonValue>,
	codeLine = ''
): ArrayViewModel[] {
	const arrays = Object.entries(locals)
		.filter(([, value]) => Array.isArray(value))
		.map(([arrayName, values]) => ({ arrayName, values: values as JsonValue[] }));
	if (!arrays.length) return [];

	const usage = parseArrayIndexUsages(codeLine);
	const integerLocals = getIntegerLocals(locals);
	const byArray = new Map<string, ArrayPointer[]>();

	for (const { arrayName } of arrays) {
		byArray.set(arrayName, []);
	}

	for (const [name, index] of integerLocals) {
		const explicitArrays = usage.get(name);
		if (explicitArrays?.size) {
			for (const arrayName of explicitArrays) {
				const array = arrays.find((item) => item.arrayName === arrayName);
				if (!array) continue;
				if (index >= 0 && index < array.values.length) {
					byArray.get(arrayName)?.push({ name, index });
				}
			}
			continue;
		}

		const validArrays = arrays.filter(({ values }) => index >= 0 && index < values.length);
		if (!validArrays.length) continue;

		const score = pointerNameScore(name);
		if (score >= 1) {
			for (const { arrayName } of validArrays) {
				byArray.get(arrayName)?.push({ name, index });
			}
		}
	}

	return arrays.map(({ arrayName, values }) => {
		const deduped = new Map<string, ArrayPointer>();
		for (const pointer of byArray.get(arrayName) || []) {
			deduped.set(`${pointer.name}:${pointer.index}`, pointer);
		}
		return {
			arrayName,
			values,
			pointers: Array.from(deduped.values()).sort((a, b) => a.name.localeCompare(b.name))
		};
	});
}

export function detectPointers(
	locals: Record<string, JsonValue>,
	arrLength: number
): Array<{ name: string; index: number }> {
	if (!arrLength) return [];
	return Object.entries(locals)
		.filter(([name, value]) => {
			if (!Number.isInteger(value)) return false;
			const index = value as number;
			if (index < 0 || index >= arrLength) return false;
			return pointerNameScore(name) >= 1;
		})
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([name, value]) => ({ name, index: value as number }));
}

function escapeHtml(text: string): string {
	return String(text)
		.replaceAll('&', '&amp;')
		.replaceAll('<', '&lt;')
		.replaceAll('>', '&gt;')
		.replaceAll('"', '&quot;')
		.replaceAll("'", '&#39;');
}

function isPrimitive(value: JsonValue | undefined): boolean {
	return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

function formatValue(value: JsonValue | undefined): string {
	if (value === undefined) return 'undefined';
	if (value === null) return 'null';
	if (typeof value === 'number' || typeof value === 'boolean') return String(value);
	if (typeof value === 'string') return JSON.stringify(value);
	return JSON.stringify(value);
}

function resolveArrayAccess(
	baseName: string,
	indexToken: string,
	locals: Record<string, JsonValue>
): JsonValue | undefined {
	if (!(baseName in locals)) return undefined;
	const baseValue = locals[baseName];
	if (!Array.isArray(baseValue)) return undefined;

	let indexValue: number | null = null;
	if (/^-?\d+$/.test(indexToken)) {
		indexValue = Number(indexToken);
	} else if (indexToken in locals && Number.isInteger(locals[indexToken])) {
		indexValue = locals[indexToken] as number;
	}

	if (indexValue === null || indexValue < 0 || indexValue >= baseValue.length) return undefined;
	return baseValue[indexValue] as JsonValue;
}

export function substituteLineWithValues(lineText: string, locals: Record<string, JsonValue>): string {
	const tokenRegex =
		/\b([A-Za-z_][A-Za-z0-9_]*)\s*\[\s*([A-Za-z_][A-Za-z0-9_]*|-?\d+)\s*\]|\b([A-Za-z_][A-Za-z0-9_]*)\b/g;
	const source = String(lineText);
	let lastIndex = 0;
	let out = '';

	for (const match of source.matchAll(tokenRegex)) {
		const [full, arrayBase, arrayIndexToken, plainIdentifier] = match;
		const start = match.index ?? 0;
		const end = start + full.length;
		out += escapeHtml(source.slice(lastIndex, start));

		if (arrayBase) {
			const resolvedValue = resolveArrayAccess(arrayBase, arrayIndexToken, locals);
			if (isPrimitive(resolvedValue)) {
				const valueText = formatValue(resolvedValue);
				out += `<mark>${escapeHtml(valueText)}</mark>`;
			} else {
				out += escapeHtml(full);
			}
		} else {
			const token = plainIdentifier || full;
			const localValue = locals[token];
			if (token in locals && isPrimitive(localValue)) {
				out += `<mark>${escapeHtml(formatValue(localValue))}</mark>`;
			} else {
				out += escapeHtml(token);
			}
		}
		lastIndex = end;
	}

	out += escapeHtml(source.slice(lastIndex));
	return out;
}
