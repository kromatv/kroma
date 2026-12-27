// @vitest-environment jsdom

import { ModuleId } from '@kromatv/client/modules';
import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  foldOpEvent,
  type OpModule,
  opPct,
  runningPct,
  runningRows,
  type StoreOp,
} from '#admin/features/modules/module-ops';
import { createStoreOps } from '#admin/features/modules/module-ops-store';
import {
  ModuleOpsProvider as RootModuleOpsProvider,
  useModuleOps,
} from '#admin/features/modules/module-ops-provider.component';
import { planOf } from '#admin/features/modules/module-store.fixture';
import {
  answeringClient,
  ConsoleStage,
  offlineClient,
} from '#admin/shared/platform/console.fixture';

type SocketEvent = { type: string } & Record<string, unknown>;

interface Listening {
  onEvent: (e: SocketEvent) => void;
  token: () => string | undefined;
  refresh: () => Promise<unknown>;
}

const H = vi.hoisted(() => ({
  sockets: [] as Array<
    Listening & { connect: ReturnType<typeof vi.fn>; close: ReturnType<typeof vi.fn> }
  >,
}));

vi.mock('@kromatv/client/events', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@kromatv/client/events')>()),
  KromaEvents: class {
    connect = vi.fn();
    close = vi.fn();
    constructor(_base: string, opts: Listening) {
      H.sockets.push({ ...opts, connect: this.connect, close: this.close });
    }
  },
}));

beforeEach(() => {
  H.sockets.length = 0;
});

const started = {
  type: 'module.op.started' as const,
  op: 'op1',
  kind: 'install' as const,
  requested: 'tv.kroma.torrents',
  modules: [
    { id: ModuleId.parse('tv.kroma.indexer'), name: 'Indexers', version: '0.1.0', size: 1000 },
    { id: ModuleId.parse('tv.kroma.torrents'), name: 'Torrents', version: '0.1.5', size: 4000 },
  ],
};

function op(ops: Record<string, StoreOp>, id: string): StoreOp {
  const found = ops[id];
  if (!found) {
    throw new Error(`missing op ${id}`);
  }
  return found;
}

function mod(o: StoreOp, id: string): OpModule {
  const found = o.modules[id];
  if (!found) {
    throw new Error(`missing module ${id}`);
  }
  return found;
}

describe('foldOpEvent', () => {
  it('folds a full install lifecycle into per-module state', () => {
    let ops: Record<string, StoreOp> = {};
    ops = foldOpEvent(ops, started);
    expect(op(ops, 'op1').order).toEqual(['tv.kroma.indexer', 'tv.kroma.torrents']);
    expect(mod(op(ops, 'op1'), 'tv.kroma.indexer').phase).toBe('wait');
    expect(mod(op(ops, 'op1'), 'tv.kroma.indexer').total).toBe(1000);

    ops = foldOpEvent(ops, {
      type: 'module.op.progress',
      op: 'op1',
      id: ModuleId.parse('tv.kroma.indexer'),
      phase: 'download',
      received: 500,
      total: 1000,
    });
    expect(mod(op(ops, 'op1'), 'tv.kroma.indexer').phase).toBe('download');
    expect(opPct(mod(op(ops, 'op1'), 'tv.kroma.indexer'))).toBe(50);

    ops = foldOpEvent(ops, {
      type: 'module.op.progress',
      op: 'op1',
      id: ModuleId.parse('tv.kroma.indexer'),
      phase: 'install',
    });
    expect(mod(op(ops, 'op1'), 'tv.kroma.indexer').received).toBe(500);

    ops = foldOpEvent(ops, {
      type: 'module.op.done',
      op: 'op1',
      id: ModuleId.parse('tv.kroma.indexer'),
      version: '0.1.0',
    });
    expect(mod(op(ops, 'op1'), 'tv.kroma.indexer').phase).toBe('done');
    expect(opPct(mod(op(ops, 'op1'), 'tv.kroma.indexer'))).toBe(100);
    expect(op(ops, 'op1').finished).toBe(false);

    ops = foldOpEvent(ops, { type: 'module.op.finished', op: 'op1', ok: true });
    expect(op(ops, 'op1').finished).toBe(true);
    expect(op(ops, 'op1').ok).toBe(true);
  });

  it('appends a module the started frame did not list', () => {
    let ops = foldOpEvent({}, started);
    ops = foldOpEvent(ops, {
      type: 'module.op.progress',
      op: 'op1',
      id: ModuleId.parse('tv.kroma.vpn'),
      phase: 'download',
      received: 1,
      total: 10,
    });
    expect(op(ops, 'op1').order).toEqual(['tv.kroma.indexer', 'tv.kroma.torrents', 'tv.kroma.vpn']);
  });

  it('ignores frames for an op it never saw start and unknown types', () => {
    const ops = foldOpEvent(
      {},
      { type: 'module.op.progress', op: 'ghost', id: ModuleId.parse('x'), phase: 'download' },
    );
    expect(ops).toEqual({});
    const after = foldOpEvent(
      {},
      { type: 'module.changed', id: ModuleId.parse('x'), enabled: true },
    );
    expect(after).toEqual({});
  });

  it('drops finished ops when a new one starts', () => {
    let ops = foldOpEvent({}, started);
    ops = foldOpEvent(ops, { type: 'module.op.finished', op: 'op1', ok: true });
    ops = foldOpEvent(ops, { ...started, op: 'op2' });
    expect(Object.keys(ops)).toEqual(['op2']);
  });

  it('reports an indeterminate pct without a total', () => {
    let ops = foldOpEvent({}, started);
    ops = foldOpEvent(ops, {
      type: 'module.op.progress',
      op: 'op1',
      id: ModuleId.parse('tv.kroma.vpn'),
      phase: 'download',
      received: 5,
    });
    expect(opPct(mod(op(ops, 'op1'), 'tv.kroma.vpn'))).toBeNull();
  });

  it('ignores a done or finished frame for an op it never saw start', () => {
    expect(
      foldOpEvent(
        {},
        { type: 'module.op.done', op: 'ghost', id: ModuleId.parse('x'), version: '1.0.0' },
      ),
    ).toEqual({});
    expect(foldOpEvent({}, { type: 'module.op.finished', op: 'ghost', ok: false })).toEqual({});
  });

  it('appends a module it first hears of in a done frame', () => {
    let ops = foldOpEvent({}, started);
    ops = foldOpEvent(ops, {
      type: 'module.op.done',
      op: 'op1',
      id: ModuleId.parse('tv.kroma.vpn'),
      version: '2.0.0',
    });
    expect(op(ops, 'op1').order).toEqual(['tv.kroma.indexer', 'tv.kroma.torrents', 'tv.kroma.vpn']);
    expect(mod(op(ops, 'op1'), 'tv.kroma.vpn')).toMatchObject({ phase: 'done', version: '2.0.0' });
  });

  it('leaves a module the registry gave no size for indeterminate', () => {
    const ops = foldOpEvent(
      {},
      {
        ...started,
        modules: [{ id: ModuleId.parse('tv.kroma.notes'), name: 'Notes', version: '0.1.0' }],
      },
    );
    expect(mod(op(ops, 'op1'), 'tv.kroma.notes').total).toBeNull();
  });

  it('keeps the error a failed op finished with', () => {
    let ops = foldOpEvent({}, started);
    ops = foldOpEvent(ops, {
      type: 'module.op.finished',
      op: 'op1',
      ok: false,
      error: 'checksum mismatch',
    });
    expect(op(ops, 'op1')).toMatchObject({ finished: true, ok: false, error: 'checksum mismatch' });
  });
});

describe('runningPct', () => {
  it('fills the bar for done and install, empties it while waiting', () => {
    expect(runningPct('done', null)).toBe(100);
    expect(runningPct('done', 12)).toBe(100);
    expect(runningPct('download', 42)).toBe(42);
    expect(runningPct('wait', null)).toBe(0);
    expect(runningPct('install', null)).toBe(100);
  });
});

describe('runningRows', () => {
  it('lists the planned modules, then those the server added while installing', () => {
    const plan = planOf('tv.kroma.torrents', 'Torrents');
    const keys = ModuleId.parse('tv.kroma.keys');
    const running = op(
      foldOpEvent(foldOpEvent({}, started), {
        type: 'module.op.done',
        op: 'op1',
        id: keys,
        version: '1.0.0',
      }),
      'op1',
    );

    const rows = runningRows(plan, running);

    expect(rows).toEqual([
      { id: 'tv.kroma.torrents', name: 'Torrents' },
      { id: 'tv.kroma.indexer', name: 'Indexers' },
      { id: 'tv.kroma.keys', name: 'tv.kroma.keys' },
    ]);
  });

  it('shows nothing before a plan or an operation exists', () => {
    expect(runningRows(null, undefined)).toEqual([]);
  });
});

describe('app-owned module operations', () => {
  it('shares a lazy socket between subscriptions and closes it with the last one', () => {
    const owner = createStoreOps('http://kroma.test', offlineClient());
    const page = owner.subscribe(vi.fn());
    const dialog = owner.subscribe(vi.fn());
    expect(H.sockets).toHaveLength(1);
    const socket = H.sockets[0];
    expect(socket?.connect).toHaveBeenCalledTimes(1);
    socket?.onEvent({ ...started, op: 'live' });
    expect(owner.getSnapshot().live?.finished).toBe(false);
    page();
    expect(socket?.close).not.toHaveBeenCalled();
    dialog();
    expect(socket?.close).toHaveBeenCalledTimes(1);
  });

  it('listens under the session of the client, renewed when it runs out', async () => {
    const client = answeringClient({}, [], 't-1');
    const refresh = vi.spyOn(client, 'refreshSession').mockResolvedValue(undefined);
    createStoreOps('http://kroma.test', client).subscribe(vi.fn());

    await H.sockets[0]?.refresh();

    expect(H.sockets[0]?.token()).toBe('t-1');
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('gives consumers within one root the same live history and active-module view', () => {
    const view = renderHook(() => [useModuleOps(), useModuleOps()], { wrapper: ModuleOpsProvider });
    expect(H.sockets).toHaveLength(1);
    const socket = H.sockets[0];
    act(() => socket?.onEvent({ type: 'library.changed' }));
    expect(view.result.current[0]?.ops).toEqual({});
    act(() => socket?.onEvent({ ...started, op: 'live' }));
    expect(view.result.current[0]?.ops).toBe(view.result.current[1]?.ops);
    expect(view.result.current[0]?.activeByModule.get('tv.kroma.indexer')).toMatchObject({
      op: 'live',
      phase: 'wait',
    });
    act(() => socket?.onEvent({ type: 'module.op.finished', op: 'live', ok: true }));
    expect(view.result.current[0]?.activeByModule.size).toBe(0);
  });

  it('keeps roots and their socket cleanup independent', () => {
    const first = renderHook(useModuleOps, { wrapper: ModuleOpsProvider });
    const second = renderHook(useModuleOps, { wrapper: ModuleOpsProvider });
    expect(H.sockets).toHaveLength(2);
    const a = H.sockets[0];
    const b = H.sockets[1];
    act(() => a?.onEvent({ ...started, op: 'first' }));
    expect(first.result.current.ops.first).toBeTruthy();
    expect(second.result.current.ops).toEqual({});
    first.unmount();
    expect(a?.close).toHaveBeenCalledTimes(1);
    expect(b?.close).not.toHaveBeenCalled();
  });
});

function ModuleOpsProvider({ children }: Readonly<{ children?: ReactNode }>) {
  return createElement(ConsoleStage, null, createElement(RootModuleOpsProvider, null, children));
}
