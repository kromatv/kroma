import type { RefObject } from 'react';
import { useId } from 'react';
import type { View } from 'react-native';
import type { AnchorPlacement } from '#ui/lib/popup/anchor';
import {
  useActiveDescendant,
  useAnchoredPlacement,
  useTriggerFocus,
  useTriggerKeys,
  viewport,
} from '#ui/lib/popup/anchored-panel';
import type { PanelKeyEvent } from '#ui/lib/popup/anchored-keys.hook';
import { AnchoredPopup } from '#ui/lib/popup/anchored-popup.component';
import { useAnchorRect } from '#ui/lib/popup/beside-placement.hook';
import { useDirection } from '#ui/lib/language/direction';
import { useFocusVisible } from '#ui/lib/focus/focus-visible.hook';
import { placeBesideUnsized } from '#ui/lib/popup/place-beside';
import { useMenuChoices } from './menu-choice';
import type { MenuRowState } from './menu-context';
import { MenuEntries, type MenuSurfaceProps } from './menu-entries.component';
import { type Firing, keyRow, rowsOf, useHosts } from './menu-panel-rows';
import type { MenuLevel, RowEntry } from './menu-tree';
import { usePanelKeys } from './use-panel-keys.hook';
import { type PanelLevels, usePanelLevels } from './use-panel-levels.hook';

const MIN_WIDTH = 184;
const MAX_HEIGHT = 400;
const PAD = 6;
const BESIDE = { width: MIN_WIDTH, maxHeight: MAX_HEIGHT, align: 'start', gap: 0 } as const;

interface LevelProps {
  level: MenuLevel;
  listId: string;
  rowAt: (entry: RowEntry) => MenuRowState;
}

function LevelPopup({
  level,
  listId,
  rowAt,
  at,
  onDismiss,
}: Readonly<LevelProps & { at: AnchorPlacement; onDismiss?: () => void }>) {
  return (
    <AnchoredPopup at={at} role="menu" label={level.label} listId={listId} onDismiss={onDismiss}>
      <MenuEntries entries={level.entries} rowAt={rowAt} />
    </AnchoredPopup>
  );
}

function SubmenuPopup({ host, ...level }: Readonly<LevelProps & { host: RefObject<View | null> }>) {
  const direction = useDirection();
  const box = useAnchorRect(host);
  if (!box) {
    return null;
  }
  const around = {
    left: box.left - PAD,
    top: box.top - PAD,
    width: box.width + 2 * PAD,
    height: box.height + 2 * PAD,
  };
  return (
    <LevelPopup
      {...level}
      at={placeBesideUnsized(around, viewport(), { ...BESIDE, side: 'end', direction })}
    />
  );
}

function usePanelIds() {
  const baseId = useId();
  return {
    rowId: (depth: number, index: number) => `${baseId}-${depth}-${index}`,
    listId: (depth: number) => `${baseId}-list-${depth}`,
  };
}

function usePlacement({ anchor, align, point }: Readonly<MenuSurfaceProps>) {
  const direction = useDirection();
  const anchored = useAnchoredPlacement(anchor, {
    minWidth: MIN_WIDTH,
    maxHeight: MAX_HEIGHT,
    align,
    grow: align !== 'end',
  });
  if (!point) {
    return anchored;
  }
  return placeBesideUnsized(point.box, viewport(), { ...BESIDE, side: point.side, direction });
}

type PanelIds = ReturnType<typeof usePanelIds>;

function useTriggerWiring(
  anchor: RefObject<View | null>,
  {
    panel,
    ids,
    onKeyDown,
  }: { panel: PanelLevels; ids: PanelIds; onKeyDown: (event: PanelKeyEvent) => void },
) {
  const { deepest, activeAt } = panel;
  const { rowId } = ids;
  const active = activeAt(deepest);
  useTriggerFocus(anchor);
  useTriggerKeys(anchor, { listId: ids.listId(0), haspopup: 'menu', onKeyDown });
  useActiveDescendant(
    anchor,
    active < 0 ? rowId(deepest - 1, activeAt(deepest - 1)) : rowId(deepest, active),
  );
}

function Levels({
  panel,
  rowAt,
  listId,
  at,
  onDismiss,
  hostAt,
}: Readonly<{
  panel: PanelLevels;
  rowAt: (level: MenuLevel, depth: number) => (entry: RowEntry) => MenuRowState;
  listId: (depth: number) => string;
  at: AnchorPlacement;
  onDismiss: () => void;
  hostAt: (depth: number) => RefObject<View | null>;
}>) {
  return panel.levels.map((level, depth) => {
    const shared = { level, listId: listId(depth), rowAt: rowAt(level, depth) };
    if (depth === 0) {
      return <LevelPopup key={level.path} {...shared} at={at} onDismiss={onDismiss} />;
    }
    return <SubmenuPopup key={level.path} {...shared} host={hostAt(depth - 1)} />;
  });
}

export function MenuPanel(props: Readonly<MenuSurfaceProps>) {
  const { onDismiss } = props;
  const ids = usePanelIds();
  const choices = useMenuChoices();
  const hosts = useHosts();
  const panel = usePanelLevels(props.level);
  const keyed = useFocusVisible(panel.actives.join('/'));
  const firing: Firing = { panel, choices, onDismiss, rowId: ids.rowId };
  const onKeyDown = usePanelKeys({
    panel,
    direction: useDirection(),
    pick: (depth, index) => keyRow(firing, depth, index),
    onClose: () => onDismiss('escape'),
  });
  useTriggerWiring(props.anchor, { panel, ids, onKeyDown });
  const at = usePlacement(props);
  if (!at) {
    return null;
  }
  return (
    <Levels
      panel={panel}
      rowAt={rowsOf({ firing, keyed, hosts })}
      listId={ids.listId}
      at={at}
      onDismiss={() => onDismiss('outside')}
      hostAt={hosts.at}
    />
  );
}
