import { animate } from "https://cdn.jsdelivr.net/npm/motion@11.11.13/+esm";

const CELL_WIDTH = 68;
const CELL_GAP = 8;
const EMPTY_CLASS = "rounded-md border border-slate-700 bg-slate-950 p-3 text-sm text-slate-400";

const pointerNames = new Set([
  "l",
  "r",
  "mid",
  "left",
  "right",
  "low",
  "high",
  "i",
  "j",
  "k",
  "ptr",
  "pivot",
  "start",
  "end",
  "lo",
  "hi",
]);
const els = {
  loadDefaultBtn: document.querySelector("#load-default-btn"),
  traceFileInput: document.querySelector("#trace-file-input"),
  prevBtn: document.querySelector("#prev-btn"),
  playBtn: document.querySelector("#play-btn"),
  nextBtn: document.querySelector("#next-btn"),
  valueOverlayBtn: document.querySelector("#value-overlay-btn"),
  speedSelect: document.querySelector("#speed-select"),
  stepSlider: document.querySelector("#step-slider"),
  stepLabel: document.querySelector("#step-label"),
  statusText: document.querySelector("#status-text"),
  pointerLayer: document.querySelector("#pointer-layer"),
  arrayCells: document.querySelector("#array-cells"),
  metaFunction: document.querySelector("#meta-function"),
  metaEvent: document.querySelector("#meta-event"),
  metaLine: document.querySelector("#meta-line"),
  codePreview: document.querySelector("#code-preview"),
  localsTable: document.querySelector("#locals-table"),
  returnValue: document.querySelector("#return-value"),
};

const state = {
  trace: [],
  result: null,
  sourceLines: [],
  sourceLineOffset: 0,
  valueOverlayActive: false,
  index: 0,
  timer: null,
};

function setStatus(message) {
  els.statusText.textContent = message;
}

function resetUI() {
  els.arrayCells.innerHTML = "";
  els.pointerLayer.innerHTML = "";
  els.localsTable.innerHTML = `<div class="${EMPTY_CLASS}">No locals</div>`;
  els.metaFunction.textContent = "-";
  els.metaEvent.textContent = "-";
  els.metaLine.textContent = "-";
  els.codePreview.innerHTML = `<div class="${EMPTY_CLASS}">No source loaded</div>`;
  els.returnValue.textContent = "-";
  state.sourceLineOffset = 0;
  state.valueOverlayActive = false;
  els.valueOverlayBtn.classList.remove("bg-amber-400/30", "border-amber-300");
  updateControls();
}

function parseTraceText(rawText) {
  const text = rawText.trim();

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("Trace file must be valid JSON. Regenerate with `python3 test.py`.");
  }

  if (Array.isArray(parsed)) {
    return { result: null, trace: parsed, source: null };
  }
  if (parsed && Array.isArray(parsed.trace)) {
    return { result: parsed.result ?? null, trace: parsed.trace, source: parsed.source ?? null };
  }
  throw new Error("Expected JSON format: { result, trace: [...] }");
}

function parseLocalValue(value) {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();

  if (/^-?\d+$/.test(trimmed)) {
    return Number(trimmed);
  }
  if (/^-?\d+\.\d+$/.test(trimmed)) {
    return Number(trimmed);
  }
  if (trimmed === "True") {
    return true;
  }
  if (trimmed === "False") {
    return false;
  }
  if (trimmed === "None") {
    return null;
  }

  if (
    (trimmed.startsWith("[") && trimmed.endsWith("]")) ||
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("(") && trimmed.endsWith(")"))
  ) {
    try {
      const normalizedTuple = trimmed.startsWith("(") ? `[${trimmed.slice(1, -1)}]` : trimmed;
      return JSON.parse(normalizedTuple);
    } catch {
      return value;
    }
  }

  return value;
}

function normalizeTrace(rawTrace) {
  return rawTrace.map((step) => {
    const locals = step.locals || {};
    const normalizedLocals = {};
    for (const [name, value] of Object.entries(locals)) {
      normalizedLocals[name] = parseLocalValue(value);
    }
    return {
      ...step,
      locals: normalizedLocals,
    };
  });
}

function detectMainFunction(trace) {
  const counts = new Map();

  for (const step of trace) {
    const fn = step.function;
    if (!fn || fn === "<module>" || fn === "<lambda>") {
      continue;
    }

    const weight = step.event === "line" ? 2 : 1;
    counts.set(fn, (counts.get(fn) || 0) + weight);
  }

  let bestFn = null;
  let bestScore = -1;
  for (const [fn, score] of counts.entries()) {
    if (score > bestScore) {
      bestFn = fn;
      bestScore = score;
    }
  }
  return bestFn;
}

function isLogicLine(code) {
  const trimmed = (code || "").trim();
  return /^(while|for|if|elif|return|try|match)\b/.test(trimmed);
}

function focusOnMainLogic(trace) {
  if (!trace.length) {
    return trace;
  }

  const mainFunction = detectMainFunction(trace);
  if (!mainFunction) {
    return trace;
  }

  const onlyMainFunction = trace.filter((step) => step.function === mainFunction);
  if (!onlyMainFunction.length) {
    return trace;
  }

  const firstLogicIndex = onlyMainFunction.findIndex(
    (step) => step.event === "line" && isLogicLine(step.code),
  );
  if (firstLogicIndex <= 0) {
    return onlyMainFunction;
  }

  return onlyMainFunction.slice(firstLogicIndex);
}

function escapeHtml(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function formatValueForCode(value) {
  if (value === null) {
    return "null";
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function isPrimitiveValue(value) {
  return value === null || ["string", "number", "boolean"].includes(typeof value);
}

function resolveArrayAccess(baseName, indexToken, locals) {
  if (!Object.prototype.hasOwnProperty.call(locals, baseName)) {
    return null;
  }
  const baseValue = locals[baseName];
  if (!Array.isArray(baseValue)) {
    return null;
  }

  let indexValue = null;
  if (/^-?\d+$/.test(indexToken)) {
    indexValue = Number(indexToken);
  } else if (Object.prototype.hasOwnProperty.call(locals, indexToken)) {
    const candidate = locals[indexToken];
    if (typeof candidate === "number" && Number.isInteger(candidate)) {
      indexValue = candidate;
    }
  }

  if (indexValue == null || indexValue < 0 || indexValue >= baseValue.length) {
    return null;
  }
  return baseValue[indexValue];
}

function substituteLineWithValues(lineText, locals) {
  const tokenRegex =
    /\b([A-Za-z_][A-Za-z0-9_]*)\s*\[\s*([A-Za-z_][A-Za-z0-9_]*|-?\d+)\s*\]|\b([A-Za-z_][A-Za-z0-9_]*)\b/g;
  const source = String(lineText);
  let lastIndex = 0;
  let out = "";

  for (const match of source.matchAll(tokenRegex)) {
    const [full, arrayBase, arrayIndexToken, plainIdentifier] = match;
    const start = match.index ?? 0;
    const end = start + full.length;

    out += escapeHtml(source.slice(lastIndex, start));

    if (arrayBase) {
      const resolvedValue = resolveArrayAccess(arrayBase, arrayIndexToken, locals);
      if (isPrimitiveValue(resolvedValue)) {
        const valueText = formatValueForCode(resolvedValue);
        out += `<span class="rounded bg-amber-400/20 px-0.5 text-amber-200">${escapeHtml(valueText)}</span>`;
      } else {
        out += escapeHtml(full);
      }
    } else {
      const token = plainIdentifier || full;
      if (
        Object.prototype.hasOwnProperty.call(locals, token) &&
        isPrimitiveValue(locals[token])
      ) {
        const valueText = formatValueForCode(locals[token]);
        out += `<span class="rounded bg-amber-400/20 px-0.5 text-amber-200">${escapeHtml(valueText)}</span>`;
      } else {
        out += escapeHtml(token);
      }
    }

    lastIndex = end;
  }

  out += escapeHtml(source.slice(lastIndex));
  return out;
}

function buildSourceLines(source, trace) {
  if (typeof source === "string" && source.length) {
    return source.replace(/\r\n/g, "\n").split("\n");
  }

  if (!trace.length) {
    return [];
  }

  const byLine = new Map();
  let maxLine = 0;
  for (const step of trace) {
    const line = Number(step.line);
    if (!Number.isInteger(line) || line <= 0) {
      continue;
    }
    if (!byLine.has(line) && typeof step.code === "string") {
      byLine.set(line, step.code);
    }
    maxLine = Math.max(maxLine, line);
  }

  const lines = [];
  for (let i = 1; i <= maxLine; i += 1) {
    lines.push(byLine.get(i) ?? "");
  }
  return lines;
}

function inferSourceLineOffset(sourceLines, trace) {
  if (!sourceLines.length || !trace.length) {
    return 0;
  }

  const candidates = [-3, -2, -1, 0, 1, 2, 3];
  let bestOffset = 0;
  let bestScore = -1;

  const sample = trace.filter((s) => s.event === "line" && typeof s.code === "string" && s.code.trim()).slice(0, 30);
  for (const offset of candidates) {
    let score = 0;
    for (const step of sample) {
      const sourceIdx = Number(step.line) + offset - 1;
      if (sourceIdx < 0 || sourceIdx >= sourceLines.length) {
        continue;
      }
      if ((sourceLines[sourceIdx] || "").trim() === step.code.trim()) {
        score += 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestOffset = offset;
    }
  }

  return bestOffset;
}

function renderCodePreview(activeLine, effectiveLocals = {}) {
  if (!state.sourceLines.length) {
    els.codePreview.innerHTML = `<div class="${EMPTY_CLASS}">No source loaded</div>`;
    return;
  }

  const activeSourceLine = activeLine + state.sourceLineOffset;

  const html = state.sourceLines
    .map((lineText, idx) => {
      const lineNo = idx + 1;
      const isActive = lineNo === activeSourceLine;
      const rowClass = isActive
        ? "flex bg-indigo-500/20 text-indigo-100"
        : "flex text-slate-300 hover:bg-slate-800/40";
      const numClass = isActive ? "text-indigo-200" : "text-slate-500";
      const code = lineText.length
        ? state.valueOverlayActive
          ? substituteLineWithValues(lineText, effectiveLocals)
          : escapeHtml(lineText)
        : "&nbsp;";
      return `<div id="code-row-${lineNo}" class="${rowClass}"><span class="w-10 shrink-0 select-none border-r border-slate-800 pr-2 text-right ${numClass}">${lineNo}</span><span class="pl-2 whitespace-pre">${code}</span></div>`;
    })
    .join("");

  els.codePreview.innerHTML = html;

  const activeEl = document.querySelector(`#code-row-${activeSourceLine}`);
  if (activeEl) {
    activeEl.scrollIntoView({ block: "center", behavior: "smooth" });
  }
}

function renderCurrentCodePreview() {
  if (!state.trace.length) {
    return;
  }
  const step = state.trace[state.index];
  const effectiveLocals = getEffectiveLocals(state.index);
  renderCodePreview(Number(step.line) || -1, effectiveLocals);
}

function setValueOverlayActive(active) {
  if (state.valueOverlayActive === active) {
    return;
  }
  state.valueOverlayActive = active;
  els.valueOverlayBtn.classList.toggle("bg-amber-400/30", active);
  els.valueOverlayBtn.classList.toggle("border-amber-300", active);
  renderCurrentCodePreview();
}

function getEffectiveLocals(index) {
  const current = state.trace[index];
  if (!current) {
    return {};
  }

  const currentLocals = current.locals || {};
  if (current.event !== "line") {
    return currentLocals;
  }

  const next = state.trace[index + 1];
  if (!next) {
    return currentLocals;
  }

  // Python line tracing records state before executing the line.
  // Use the next step's locals in the same function so assignments
  // (e.g. l = 0) appear on the line where they happen.
  if (next.function === current.function && next.locals) {
    return next.locals;
  }

  return currentLocals;
}

function findPrimaryArray(locals) {
  const entries = Object.entries(locals).filter(([, value]) => Array.isArray(value));
  if (!entries.length) {
    return { name: null, values: [] };
  }

  const preferred = entries.find(([name]) => name === "arr" || name === "nums" || name === "array");
  const [name, values] = preferred || entries[0];
  return { name, values };
}

function detectPointers(locals, arrLength) {
  if (!arrLength) {
    return [];
  }

  return Object.entries(locals)
    .filter(([name, value]) => {
      if (!Number.isInteger(value)) {
        return false;
      }
      if (value < 0 || value >= arrLength) {
        return false;
      }

      const lower = name.toLowerCase();
      if (pointerNames.has(lower)) {
        return true;
      }
      return /(idx|index|ptr)/.test(lower);
    })
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, value]) => ({ name, index: value }));
}

function renderLocals(locals) {
  const entries = Object.entries(locals);
  if (!entries.length) {
    els.localsTable.innerHTML = `<div class="${EMPTY_CLASS}">No locals</div>`;
    return;
  }

  els.localsTable.innerHTML = "";
  for (const [key, value] of entries) {
    const row = document.createElement("div");
    row.className = "mb-2 grid grid-cols-[120px_1fr] items-center gap-2";

    const k = document.createElement("div");
    k.className = "font-mono text-xs text-slate-300";
    k.textContent = key;

    const v = document.createElement("div");
    v.className = "rounded-md border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs text-slate-200";
    v.textContent = typeof value === "string" ? value : JSON.stringify(value);

    row.append(k, v);
    els.localsTable.appendChild(row);
  }
}

function pointerX(index) {
  return index * (CELL_WIDTH + CELL_GAP) + 6;
}

function pointerTheme(name) {
  const lower = name.toLowerCase();
  if (lower === "mid") {
    return { bg: "#fbbf24", border: "#f59e0b", text: "#111827" };
  }
  if (lower === "r" || lower === "right" || lower === "hi" || lower === "high") {
    return { bg: "#7dd3fc", border: "#38bdf8", text: "#0f172a" };
  }
  return { bg: "#86efac", border: "#4ade80", text: "#0f172a" };
}

function applyPointerStyle(node, name) {
  const theme = pointerTheme(name);
  node.style.backgroundColor = theme.bg;
  node.style.borderColor = theme.border;
  node.style.color = theme.text;
}

function setCellActive(cell, isActive) {
  cell.classList.toggle("border-amber-300", isActive);
  cell.classList.toggle("ring-2", isActive);
  cell.classList.toggle("ring-amber-400/40", isActive);
}

function renderArray(values, pointers) {
  els.arrayCells.innerHTML = "";
  els.pointerLayer.innerHTML = "";

  if (!values.length) {
    els.arrayCells.innerHTML = `<div class="${EMPTY_CLASS}">No array found in this step.</div>`;
    return;
  }

  const pointerIndexSet = new Set(pointers.map((p) => p.index));

  values.forEach((value, idx) => {
    const cell = document.createElement("div");
    cell.className = "array-cell grid h-[84px] w-[68px] content-center justify-items-center rounded-lg border border-slate-600 bg-slate-800";
    setCellActive(cell, pointerIndexSet.has(idx));

    const idxEl = document.createElement("div");
    idxEl.className = "text-[11px] text-slate-400";
    idxEl.textContent = `[${idx}]`;

    const valEl = document.createElement("div");
    valEl.className = "text-lg font-bold text-slate-100";
    valEl.textContent = String(value);

    cell.append(idxEl, valEl);
    els.arrayCells.appendChild(cell);
  });

  pointers.forEach((pointer, rank) => {
    const badge = document.createElement("div");
    badge.className =
      "pointer absolute top-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold shadow";
    badge.dataset.pointer = pointer.name;
    applyPointerStyle(badge, pointer.name);
    badge.style.top = `${rank * 24}px`;
    badge.style.transform = `translateX(${pointerX(pointer.index)}px)`;
    badge.textContent = `${pointer.name}=${pointer.index}`;
    els.pointerLayer.appendChild(badge);
  });
}

function animatePointerUpdates(pointers) {
  const sortedPointers = [...pointers].sort((a, b) => a.name.localeCompare(b.name));
  const byName = new Map(sortedPointers.map((p, rank) => [p.name, { ...p, rank }]));
  const existing = Array.from(els.pointerLayer.querySelectorAll(".pointer"));

  existing.forEach((node) => {
    const name = node.dataset.pointer;
    if (!byName.has(name)) {
      node.remove();
      return;
    }

    const pointer = byName.get(name);
    const targetX = pointerX(pointer.index);
    node.style.top = `${pointer.rank * 24}px`;
    node.textContent = `${pointer.name}=${pointer.index}`;
    animate(node, { transform: `translateX(${targetX}px)` }, { duration: 0.35, easing: "ease-out" });
    byName.delete(name);
  });

  for (const pointer of byName.values()) {
    const badge = document.createElement("div");
    badge.className =
      "pointer absolute top-0 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold shadow";
    badge.dataset.pointer = pointer.name;
    applyPointerStyle(badge, pointer.name);
    badge.style.top = `${pointer.rank * 24}px`;
    const x = pointerX(pointer.index);
    badge.style.transform = `translateX(${x}px)`;
    badge.textContent = `${pointer.name}=${pointer.index}`;
    els.pointerLayer.appendChild(badge);
    animate(
      badge,
      {
        opacity: [0, 1],
        transform: [`translateX(${x}px) translateY(-6px)`, `translateX(${x}px) translateY(0px)`],
      },
      { duration: 0.3 },
    );
  }
}

function updateControls() {
  const total = state.trace.length;
  const disabled = total === 0;
  els.prevBtn.disabled = disabled || state.index <= 0;
  els.nextBtn.disabled = disabled || state.index >= total - 1;
  els.playBtn.disabled = disabled;
  els.valueOverlayBtn.disabled = disabled;
  els.stepSlider.disabled = disabled;
  els.stepSlider.max = String(Math.max(total - 1, 0));
  els.stepSlider.value = String(state.index);
  els.stepLabel.textContent = total ? `Step ${state.index + 1} / ${total}` : "Step 0 / 0";
}

function stopPlayback() {
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
    els.playBtn.textContent = "Play";
  }
}

function renderStep(index, usePointerAnimation = true) {
  if (!state.trace.length) {
    resetUI();
    return;
  }

  state.index = Math.max(0, Math.min(index, state.trace.length - 1));
  const step = state.trace[state.index];
  const effectiveLocals = getEffectiveLocals(state.index);

  els.metaFunction.textContent = step.function ?? "-";
  els.metaEvent.textContent = step.event ?? "-";
  els.metaLine.textContent = String(step.line ?? "-");
  renderCodePreview(Number(step.line) || -1, effectiveLocals);
  renderLocals(effectiveLocals);

  const { values } = findPrimaryArray(effectiveLocals);
  const pointers = detectPointers(effectiveLocals, values.length);

  if (!usePointerAnimation || !els.arrayCells.children.length) {
    renderArray(values, pointers);
  } else {
    const currentlyRenderedCount = els.arrayCells.querySelectorAll(".array-cell").length;
    if (currentlyRenderedCount !== values.length) {
      renderArray(values, pointers);
    } else {
      const cells = Array.from(els.arrayCells.querySelectorAll(".array-cell"));
      const pointerSet = new Set(pointers.map((p) => p.index));
      cells.forEach((cell, idx) => {
        const isActive = pointerSet.has(idx);
        const wasActive = cell.classList.contains("border-amber-300");
        setCellActive(cell, isActive);
        if (isActive && !wasActive) {
          animate(cell, { scale: [1, 1.06, 1] }, { duration: 0.35 });
        }
      });
      animatePointerUpdates(pointers);
    }
  }

  if (step.event === "return") {
    els.returnValue.textContent = step.return ?? String(state.result ?? "-");
  } else if (state.result != null) {
    els.returnValue.textContent = String(state.result);
  } else {
    els.returnValue.textContent = "-";
  }

  updateControls();
}

function stepBy(delta) {
  const target = state.index + delta;
  if (target < 0 || target >= state.trace.length) {
    stopPlayback();
    return;
  }
  renderStep(target);
}

function play() {
  if (!state.trace.length) {
    return;
  }
  if (state.timer) {
    stopPlayback();
    return;
  }

  const speed = Number(els.speedSelect.value) || 1;
  const interval = Math.max(150, Math.round(850 / speed));
  els.playBtn.textContent = "Pause";
  state.timer = setInterval(() => {
    if (state.index >= state.trace.length - 1) {
      stopPlayback();
      return;
    }
    stepBy(1);
  }, interval);
}

function loadTraceFromText(text, sourceLabel) {
  stopPlayback();
  setValueOverlayActive(false);
  try {
    const parsed = parseTraceText(text);
    const normalized = normalizeTrace(parsed.trace);
    state.trace = focusOnMainLogic(normalized);
    state.result = parsed.result;
    state.sourceLines = buildSourceLines(parsed.source, normalized);
    state.sourceLineOffset = inferSourceLineOffset(state.sourceLines, normalized);
    state.index = 0;
    renderStep(0, false);
    setStatus(`Loaded ${state.trace.length} steps from ${sourceLabel}.`);
  } catch (error) {
    state.trace = [];
    state.result = null;
    state.index = 0;
    resetUI();
    setStatus(`Failed to parse trace: ${error.message}`);
  }
}

async function loadDefaultTrace() {
  setStatus("Loading ./test.json ...");
  try {
    const response = await fetch("./test.json");
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const text = await response.text();
    loadTraceFromText(text, "test.json");
  } catch (error) {
    setStatus(`Could not load default file automatically (${error.message}). Use "Load file".`);
  }
}

function wireEvents() {
  els.loadDefaultBtn.addEventListener("click", loadDefaultTrace);
  els.prevBtn.addEventListener("click", () => stepBy(-1));
  els.nextBtn.addEventListener("click", () => stepBy(1));
  els.playBtn.addEventListener("click", play);
  els.valueOverlayBtn.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    setValueOverlayActive(true);
  });
  window.addEventListener("pointerup", () => setValueOverlayActive(false));
  window.addEventListener("pointercancel", () => setValueOverlayActive(false));
  els.valueOverlayBtn.addEventListener("blur", () => setValueOverlayActive(false));
  els.valueOverlayBtn.addEventListener("keydown", (event) => {
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      setValueOverlayActive(true);
    }
  });
  els.valueOverlayBtn.addEventListener("keyup", (event) => {
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      setValueOverlayActive(false);
    }
  });
  els.stepSlider.addEventListener("input", (event) => {
    const value = Number(event.target.value);
    renderStep(value);
  });
  els.speedSelect.addEventListener("change", () => {
    if (state.timer) {
      stopPlayback();
      play();
    }
  });
  els.traceFileInput.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }
    const text = await file.text();
    loadTraceFromText(text, file.name);
    event.target.value = "";
  });
}

resetUI();
wireEvents();
loadDefaultTrace();
