import type { StoreOpEvent } from '@kromatv/client/events';
import type { ModuleId, StorePlan } from '@kromatv/client/modules';
import type { MessageKey } from '@kromatv/i18n';

export type OpPhase = 'wait' | 'download' | 'install' | 'done';

/** The i18n key for a phase's progress label. */
export const PHASE_KEY = {
  wait: 'admin.modulesPhaseWait',
  download: 'admin.modulesPhaseDownload',
  install: 'admin.modulesPhaseInstall',
  done: 'admin.modulesPhaseDone',
} as const satisfies Record<OpPhase, MessageKey>;

export interface OpModule {
  id: ModuleId;
  name?: string | null;
  version?: string | null;
  phase: OpPhase;
  received: number;
  total: number | null;
}

/** A module taking part in an unfinished operation, with that operation's id. */
export type ActiveModule = OpModule & { op: string };

export interface StoreOp {
  op: string;
  kind: 'install' | 'update' | 'uninstall';
  requested: string;
  order: ModuleId[];
  modules: Record<string, OpModule>;
  finished: boolean;
  ok: boolean | null;
  error: string | null;
}

type Ops = Record<string, StoreOp>;
type Frame<T extends StoreOpEvent['type']> = Extract<StoreOpEvent, { type: T }>;

function blank(id: ModuleId): OpModule {
  return { id, phase: 'wait', received: 0, total: null };
}

function started(ops: Ops, e: Frame<'module.op.started'>): Ops {
  const order = e.modules.map((m) => m.id);
  const modules = Object.fromEntries(
    e.modules.map((m) => [
      m.id,
      { ...blank(m.id), name: m.name, version: m.version, total: m.size ?? null },
    ]),
  );
  const kept = Object.fromEntries(Object.entries(ops).filter(([, op]) => !op.finished));
  const { op, kind, requested } = e;
  return {
    ...kept,
    [op]: { op, kind, requested, order, modules, finished: false, ok: null, error: null },
  };
}

function withModule(
  ops: Ops,
  { op: opId, id }: { op: string; id: ModuleId },
  change: (prev: OpModule) => OpModule,
): Ops {
  const op = ops[opId];
  if (!op) {
    return ops;
  }
  const prev = op.modules[id];
  const order = prev ? op.order : [...op.order, id];
  const modules = { ...op.modules, [id]: change(prev ?? blank(id)) };
  return { ...ops, [opId]: { ...op, order, modules } };
}

function finished(ops: Ops, e: Frame<'module.op.finished'>): Ops {
  const op = ops[e.op];
  if (!op) {
    return ops;
  }
  return { ...ops, [e.op]: { ...op, finished: true, ok: e.ok, error: e.error ?? null } };
}

const FOLD: { [T in StoreOpEvent['type']]: (ops: Ops, e: Frame<T>) => Ops } = {
  'module.op.started': started,
  'module.op.progress': (ops, e) =>
    withModule(ops, e, (prev) => ({
      ...prev,
      phase: e.phase,
      received: e.received ?? prev.received,
      total: e.total ?? prev.total,
    })),
  'module.op.done': (ops, e) =>
    withModule(ops, e, (prev) => ({ ...prev, phase: 'done', version: e.version })),
  'module.op.finished': finished,
  'module.changed': (ops) => ops,
};

function foldAs<T extends StoreOpEvent['type']>(ops: Ops, e: Frame<T>): Ops {
  const fold: (ops: Ops, e: Frame<T>) => Ops = FOLD[e.type];
  return fold(ops, e);
}

/** Fold one event into the op map. Unknown ops (progress for an op whose
 * `started` frame predates this subscription) are ignored; a new `started`
 * frame drops the finished ops, so the map stays bounded. */
export function foldOpEvent(ops: Ops, e: StoreOpEvent): Ops {
  return foldAs(ops, e);
}

/** Percentage for a module's progress bar, or null while indeterminate. */
export function opPct(m: OpModule): number | null {
  if (m.phase === 'done') {
    return 100;
  }
  if (!m.total || m.total <= 0) {
    return null;
  }
  return Math.min(100, Math.round((m.received / m.total) * 100));
}

/** What a bar should show for a phase: real percent while downloading, full
 * while installing, empty while waiting. */
export function runningPct(phase: OpPhase, pct: number | null): number {
  if (phase === 'done') {
    return 100;
  }
  if (pct !== null) {
    return pct;
  }
  return phase === 'wait' ? 0 : 100;
}

/** The rows an install shows its progress on: the plan's modules, then any the
 *  server added while installing. */
export function runningRows(plan: StorePlan | null, op: StoreOp | undefined) {
  const planned = (plan?.modules ?? []).map((m) => ({ id: m.id, name: m.name }));
  const known = new Set<string>(planned.map((row) => row.id));
  const extra = (op?.order ?? [])
    .filter((id) => !known.has(id))
    .map((id) => ({ id, name: op?.modules[id]?.name ?? id }));
  return [...planned, ...extra];
}
