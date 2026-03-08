import { describe, expect, it } from 'vitest';

import { detectPointers, getEffectiveLocals, inferArrayViews, normalizeTrace } from '$lib/utils/trace';
import type { TraceStep } from '$lib/types/trace';

describe('trace utilities', () => {
	it('normalizes Python-like scalar strings', () => {
		const trace: TraceStep[] = [
			{
				step: 1,
				event: 'line',
				function: 'demo',
				line: 1,
				code: 'x = 1',
				locals: {
					x: '1',
					ok: 'True',
					none_value: 'None'
				}
			}
		];

		const normalized = normalizeTrace(trace);
		expect(normalized[0].locals.x).toBe(1);
		expect(normalized[0].locals.ok).toBe(true);
		expect(normalized[0].locals.none_value).toBe(null);
	});

	it('normalizes C#-like scalar strings', () => {
		const trace: TraceStep[] = [
			{
				step: 1,
				event: 'line',
				function: 'Demo',
				line: 1,
				code: 'flag = true;',
				locals: {
					flag: 'true',
					none_value: 'null',
					ratio: '2.5f'
				}
			}
		];

		const normalized = normalizeTrace(trace, 'csharp');
		expect(normalized[0].locals.flag).toBe(true);
		expect(normalized[0].locals.none_value).toBe(null);
		expect(normalized[0].locals.ratio).toBe(2.5);
	});

	it('derives effective locals from next line event', () => {
		const trace: TraceStep[] = [
			{
				step: 1,
				event: 'line',
				function: 'demo',
				line: 1,
				code: 'x = 1',
				locals: {}
			},
			{
				step: 2,
				event: 'line',
				function: 'demo',
				line: 2,
				code: 'return x',
				locals: { x: 1 }
			}
		];

		expect(getEffectiveLocals(trace, 0)).toEqual({ x: 1 });
	});

	it('detects common pointer names mapped to array indices', () => {
		const pointers = detectPointers(
			{
				l: 0,
				r: 4,
				ignore: 9
			},
			5
		);
		expect(pointers).toEqual([
			{ name: 'l', index: 0 },
			{ name: 'r', index: 4 }
		]);
	});

	it('maps arbitrary pointer names across multiple arrays using code context', () => {
		const arrays = inferArrayViews(
			{
				a: [5, 7, 9],
				b: [2, 4, 6, 8],
				x: 1,
				p1: 2,
				y: 3,
				p2: 0,
				other: 100
			},
			'sum = a[x] + a[p2] + b[p1] + b[y]'
		);

		expect(arrays).toHaveLength(2);
		const aModel = arrays.find((item) => item.arrayName === 'a');
		const bModel = arrays.find((item) => item.arrayName === 'b');

		expect(aModel?.pointers).toEqual([
			{ name: 'p2', index: 0 },
			{ name: 'x', index: 1 }
		]);
		expect(bModel?.pointers).toEqual([
			{ name: 'p1', index: 2 },
			{ name: 'y', index: 3 }
		]);
	});
});
