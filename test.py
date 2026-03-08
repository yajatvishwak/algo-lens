import linecache
import json
import sys
from pathlib import Path


class ExecutionTracer:
    def __init__(self):
        self.steps = []
        self.step_count = 0
        self.target_filename = "<user_code>"

    def _to_json_safe(self, value, depth=0):
        if depth > 5:
            return "<max-depth>"

        if value is None or isinstance(value, (bool, int, float, str)):
            return value

        if isinstance(value, (list, tuple, set)):
            return [self._to_json_safe(item, depth + 1) for item in value]

        if isinstance(value, dict):
            safe_dict = {}
            for key, item in value.items():
                safe_dict[str(key)] = self._to_json_safe(item, depth + 1)
            return safe_dict

        return repr(value)

    def _safe_locals(self, frame):
        snapshot = {}
        for name, value in frame.f_locals.items():
            try:
                snapshot[name] = self._to_json_safe(value)
            except Exception:
                snapshot[name] = "<unrepr-able>"
        return snapshot

    def trace(self, frame, event, arg):
        if frame.f_code.co_filename != self.target_filename:
            return self.trace

        if event == "line":
            self.step_count += 1

            lineno = frame.f_lineno
            code = linecache.getline(self.target_filename, lineno).rstrip()

            self.steps.append(
                {
                    "step": self.step_count,
                    "event": event,
                    "function": frame.f_code.co_name,
                    "line": lineno,
                    "code": code,
                    "locals": self._safe_locals(frame),
                }
            )

        elif event == "return":
            self.step_count += 1
            lineno = frame.f_lineno
            code = linecache.getline(self.target_filename, lineno).rstrip()

            self.steps.append(
                {
                    "step": self.step_count,
                    "event": event,
                    "function": frame.f_code.co_name,
                    "line": lineno,
                    "code": code,
                    "return": self._to_json_safe(arg),
                    "locals": self._safe_locals(frame),
                }
            )

        return self.trace

    def run(self, code, call_expression=None):
        self.steps = []
        self.step_count = 0

        linecache.cache[self.target_filename] = (
            len(code),
            None,
            [f"{line}\n" for line in code.splitlines()],
            self.target_filename,
        )

        globals_dict = {"__builtins__": __builtins__}
        compiled = compile(code, self.target_filename, "exec")

        sys.settrace(self.trace)
        try:
            exec(compiled, globals_dict, globals_dict)
            result = None
            if call_expression:
                result = eval(call_expression, globals_dict, globals_dict)
        finally:
            sys.settrace(None)

        return result, self.steps


code = """
def minimum_cost_for_tickets(days: list[int], costs: list[int]) -> int:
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
"""

tracer = ExecutionTracer()
result, steps = tracer.run(
    code,
    "minimum_cost_for_tickets([1,4,6,7,8,20],[2,7,15])",
)

payload = {
    "result": tracer._to_json_safe(result),
    "source": code,
    "trace": steps,
}

output_path = Path(__file__).with_name("test.json")
output_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
print(json.dumps(payload, indent=2))