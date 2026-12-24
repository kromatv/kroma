import type { CDPSession } from 'playwright';

export interface TraceEvent {
  name: string;
  ph: string;
  ts?: number;
  dur?: number;
  args?: { data?: { type?: string } };
}

type Span = TraceEvent & { dur: number };
type Task = Span & { ts: number };

const LONG_TASK_MS = 50;

const isSpan = (e: TraceEvent): e is Span => e.ph === 'X' && e.dur != null;
const isTask = (e: TraceEvent): e is Task => isSpan(e) && e.name === 'RunTask' && e.ts != null;

/** The worst task's window, in trace microseconds. A long task IS the stutter,
 * the frame the eye sees, so it deserves attribution rather than a number. */
export function longestTaskWindow(events: TraceEvent[]): { start: number; end: number } | null {
  const longest = events
    .filter(isTask)
    .reduce<Task | null>((best, task) => (best && best.dur >= task.dur ? best : task), null);
  return longest?.ts && longest.dur ? { start: longest.ts, end: longest.ts + longest.dur } : null;
}

const KINDS = new Set([
  'RunTask',
  'FunctionCall',
  'UpdateLayoutTree', // "Recalculate Style"
  'Layout',
  'Paint',
  'UpdateLayerTree',
  'CompositeLayers',
  'ParseHTML',
  'GCEvent',
  'MajorGC',
  'MinorGC',
]);

/** What the Performance panel calls the summary: how long the main thread spent
 * in each kind of work, plus the long tasks that are the visible stutters. */
export function traceSummary(events: TraceEvent[]): Record<string, number> {
  const spans = events.filter(isSpan);
  const out: Record<string, number> = {};
  for (const { name, dur } of spans.filter((span) => KINDS.has(span.name))) {
    out[name] = Math.round((out[name] ?? 0) + dur / 1000);
  }
  const tasks = spans.filter(({ name }) => name === 'RunTask').map(({ dur }) => dur / 1000);
  out.longTasks = tasks.filter((ms) => ms >= LONG_TASK_MS).length;
  out.longestTaskMs = Math.round(tasks.reduce((longest, ms) => Math.max(longest, ms), 0));
  return out;
}

const noop = (): void => undefined;

// Collect the tracing stream the Tracing domain emits after `Tracing.end`.
export function collectTrace(cdp: CDPSession): { events: Promise<TraceEvent[]> } {
  const chunks: TraceEvent[] = [];
  let settle: (v: TraceEvent[]) => void = noop;
  const events = new Promise<TraceEvent[]>((resolve) => {
    settle = resolve;
  });
  cdp.on('Tracing.dataCollected', (e) => {
    chunks.push(...((e as { value: TraceEvent[] }).value ?? []));
  });
  cdp.on('Tracing.tracingComplete', () => settle(chunks));
  return { events };
}
