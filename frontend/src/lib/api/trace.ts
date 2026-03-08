import { env } from '$env/dynamic/public';
import type { TraceErrorPayload, TracePayload, TraceRequest } from '$lib/types/trace';

const DEFAULT_API_BASE = '';
const API_BASE_URL = env.PUBLIC_API_BASE_URL || DEFAULT_API_BASE;

export async function runTrace(request: TraceRequest): Promise<TracePayload> {
	const response = await fetch(`${API_BASE_URL}/api/v1/trace`, {
		method: 'POST',
		headers: {
			'Content-Type': 'application/json'
		},
		body: JSON.stringify(request)
	});

	const data = (await response.json()) as TracePayload | TraceErrorPayload;
	if (!response.ok || !data.success) {
		const error = (data as TraceErrorPayload).error;
		throw new Error(error?.message || 'Trace request failed.');
	}
	return data;
}
