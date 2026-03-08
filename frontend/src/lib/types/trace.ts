export type JsonValue =
	| null
	| boolean
	| number
	| string
	| JsonValue[]
	| { [key: string]: JsonValue };

export type TraceLanguage = 'python' | 'csharp';

export interface TraceStep {
	step: number;
	event: string;
	function: string;
	line: number;
	code: string;
	locals: Record<string, JsonValue>;
	return?: JsonValue;
}

export interface TracePayload {
	success: true;
	language?: TraceLanguage;
	result: JsonValue;
	source: string;
	trace: TraceStep[];
}

export interface TraceErrorPayload {
	success: false;
	error: {
		type: string;
		message: string;
		detail?: string | null;
	};
}

export interface TraceRequest {
	language?: TraceLanguage;
	source_code: string;
	call_expression?: string | null;
}
