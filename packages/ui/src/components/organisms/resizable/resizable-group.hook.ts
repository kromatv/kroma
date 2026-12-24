import { useEffect, useMemo, useState } from 'react';
import { defineControl, typed, useControl } from '#ui/lib/control';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { useAutoSave } from './resizable-autosave.hook';
import type { ResizableLayoutDetails } from './resizable-context';
import { solve } from './resizable-layout';
import { createLayoutReport } from './resizable-report';
import type { GroupRoom } from './resizable-room.hook';
import { browserStorage, type ResizableStorage, readLayout } from './resizable-store';

export interface GroupLayoutProps {
  /** Present: you own the layout (controlled). A list of shares, one per
   *  panel, summing to 100. */
  layout?: readonly number[];
  /** The layout to start from, overriding what the panels' own `defaultSize`s
   *  describe. */
  defaultLayout?: readonly number[];
  onLayoutChange?: (next: readonly number[], details: ResizableLayoutDetails) => void;
  /** Fixes every seam in the group. The seams stay drawn and stop being focus
   *  stops. */
  disabled?: boolean;
  /** Keeps the layout between visits under this key. Each arrangement of the
   *  group (orientation and panel count) is stored separately, so a window
   *  crossing a breakpoint cannot restore a layout written for other panels. */
  autoSaveId?: string;
  /** Where `autoSaveId` writes. Defaults to `localStorage`, which is null off
   *  the web; a native host passes its own device store. */
  storage?: ResizableStorage | null;
}

const resizableControl = defineControl('resizable', {
  state: { layout: typed<readonly number[] | null>(null) },
  reasons: ['drag', 'commit', 'restore'],
});

function useSaved(props: GroupLayoutProps, arrangement: string) {
  const { storage, autoSaveId, defaultLayout } = props;
  const store = useMemo(() => (storage === undefined ? browserStorage() : storage), [storage]);
  const [restored] = useState(
    () => readLayout(store, autoSaveId, arrangement) ?? defaultLayout ?? null,
  );
  return { store, autoSaveId, arrangement, restored };
}

function useReport({ onLayoutChange }: GroupLayoutProps) {
  const tellCaller = useStableCallback((next: readonly number[], details: ResizableLayoutDetails) =>
    onLayoutChange?.(next, details),
  );
  const [report] = useState(() => createLayoutReport(tellCaller));
  return report;
}

/** The layout a group is drawn with, fitted to its room: the one somebody asked
 *  for, or the opening one until then. `commit` asks for another. */
export function useGroupLayout(
  props: GroupLayoutProps,
  arrangement: string,
  { limits, opened }: GroupRoom,
) {
  const { layout: asked, disabled = false } = props;
  const { restored, ...saved } = useSaved(props, arrangement);
  const report = useReport(props);
  const [{ layout: wish, setLayout }] = useControl(resizableControl, {
    layout: asked,
    defaultLayout: restored,
    onLayoutChange: report.tell,
    disabled,
  });
  const mine = wish?.length === limits.length ? wish : null;
  const layout = useMemo(() => (mine ? solve(mine, limits) : opened), [mine, limits, opened]);

  useEffect(() => report.follow(layout), [report, layout]);
  useAutoSave({ ...saved, mine, restore: setLayout });

  const commit = (next: readonly number[], why: 'commit' | 'drag') => {
    if (!report.heard(next)) {
      setLayout(next, why);
    } else if (why === 'commit') {
      report.settle(next);
    }
  };
  return { layout, commit };
}
