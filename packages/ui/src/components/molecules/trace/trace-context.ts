import type { ColorValue, TypeRole } from '#ui/core';
import type { ControlSize } from '#ui/lib/field/field-shell';
import { partContext } from '#ui/lib/parts/part-context';

/** Where the work a step reports stands: finished (`done`), under way
 *  (`running`), failed (`error`) or not started yet (`pending`). */
type TraceTone = 'done' | 'running' | 'error' | 'pending';

interface TraceShape {
  text: TypeRole;
  glyph: number;
  gap: number;
  py: number;
}

const SHAPE: Record<ControlSize, TraceShape> = {
  sm: { text: 'meta', glyph: 14, gap: 6, py: 4 },
  md: { text: 'body', glyph: 16, gap: 8, py: 5 },
  tv: { text: 'bodyTv', glyph: 22, gap: 12, py: 8 },
};

const INK: Record<TraceTone, { title: ColorValue; mark: ColorValue }> = {
  done: { title: 'textMuted', mark: 'textDim' },
  running: { title: 'text', mark: 'textMuted' },
  error: { title: 'danger', mark: 'danger' },
  pending: { title: 'textDim', mark: 'textDim' },
};

const WASH = 6;

interface TraceList {
  size: ControlSize;
  shape: TraceShape;
}

interface TraceStep {
  tone: TraceTone;
  open: boolean;
}

const [TraceContext, useTrace] = partContext<TraceList>('Trace.Root');

const [TraceItemContext, useTraceItem] = partContext<TraceStep>('Trace.Item');

export type { TraceList, TraceShape, TraceStep, TraceTone };
export { INK, SHAPE, TraceContext, TraceItemContext, useTrace, useTraceItem, WASH };
