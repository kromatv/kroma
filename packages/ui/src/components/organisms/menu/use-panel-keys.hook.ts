import type { TextDirection } from '@kromatv/i18n';
import { type PanelKeyEvent, useListKeys } from '#ui/lib/popup/anchored-keys.hook';
import { armEscapeGuard } from '#ui/lib/keys/escape-guard';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import type { MenuRowSpec } from './menu-tree';
import type { PanelLevels } from './use-panel-levels.hook';

interface PanelKeysAt {
  panel: PanelLevels;
  direction: TextDirection;
  pick: (depth: number, index: number) => void;
  onClose: () => void;
}

type Sideways = 'in' | 'out' | null;

function sideways(key: string, direction: TextDirection): Sideways {
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') {
    return null;
  }
  return (key === 'ArrowRight') === (direction === 'ltr') ? 'in' : 'out';
}

function opens(step: Sideways, row: MenuRowSpec | undefined): boolean {
  return step === 'in' && row?.submenu !== undefined;
}

function closes(key: string, step: Sideways, deepest: number): boolean {
  return (step === 'out' || key === 'Escape') && deepest > 0;
}

function rowsOf(rows: readonly MenuRowSpec[]) {
  return {
    disabledAt: (index: number) => rows[index]?.disabled === true,
    labelAt: (index: number) => rows[index]?.label ?? '',
  };
}

function claim(event: PanelKeyEvent): void {
  event.preventDefault();
  event.stopPropagation?.();
  if (event.nativeEvent.key === 'Escape') {
    armEscapeGuard();
  }
}

/** The keyboard of a panel with submenus, on the deepest level open: the list
 *  keys there, the arrow toward the row's end opening a submenu and the one
 *  toward its start, like Escape, closing one. An arrow with nothing to open or
 *  close is left to whatever holds the menu, such as a <Menubar>. */
function usePanelKeys({ panel, direction, pick, onClose }: PanelKeysAt) {
  const { level, deepest, activeAt, highlight, pop } = panel;
  const active = activeAt(deepest);
  const list = useListKeys({
    count: level.rows.length,
    active,
    setActive: (index) => highlight(deepest, index),
    ...rowsOf(level.rows),
    onPick: (index) => pick(deepest, index),
    onClose,
  });
  return useStableCallback((event: PanelKeyEvent) => {
    const { key } = event.nativeEvent;
    const step = sideways(key, direction);
    if (opens(step, level.rows[active])) {
      claim(event);
      pick(deepest, active);
    } else if (closes(key, step, deepest)) {
      claim(event);
      pop();
    } else {
      list.onKeyDown(event);
    }
  });
}

export { usePanelKeys };
