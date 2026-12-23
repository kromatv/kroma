import { isValidElement, type ReactNode, useMemo, useRef, useState } from 'react';
import { Animated, type LayoutChangeEvent, type View } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { styles, useStyles } from '#ui/core';
import { BOTTOM_DOCK } from '#ui/lib/layout/bottom-dock';
import { type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { partsOf, sortParts } from '#ui/lib/parts/parts';
import { useFadeRise } from '#ui/lib/motion/use-fade-rise.hook';
import { Actions } from './selection-bar-actions.component';
import { Announce } from './selection-bar-announce.component';
import {
  SelectionBarContext,
  type SelectionBarState,
  useSelectionBar,
} from './selection-bar-context';
import { useSelectionKeys } from './selection-bar-keys.hook';
import { Clear, Item, SelectAll, Status } from './selection-bar-parts.component';

type SelectionBarPlacement = 'floating' | 'inline';

const COMPACT_BELOW = 600;

interface SelectionBarRootProps {
  /** At 0 the bar leaves with its exit motion, still showing the last count. */
  count: number;
  /** Called by <SelectionBar.Clear> and by Escape. */
  onClear: () => void;
  label: string;
  /** Defaults to `floating`: raised, centred, and sticky at the viewport's foot on the web. */
  placement?: SelectionBarPlacement;
  /** The shell every control on the bar stands at; defaults to the app's (`setEntryDefaults`). */
  size?: ControlSize;
  /** A direct Clear leads the bar and a direct Actions ends it; a direct Status is announced. */
  children: ReactNode;
}

interface Sorted {
  clear: ReactNode[];
  middle: ReactNode[];
  actions: ReactNode[];
  status: string;
}

function spoken(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(spoken).join('');
  }
  return isValidElement<{ children?: ReactNode }>(node) ? spoken(node.props.children) : '';
}

function sort(children: ReactNode): Sorted {
  const [clear, actions, middle] = sortParts(children, Clear, Actions);
  return { clear, middle, actions, status: spoken(partsOf(middle, Status).at(-1)) };
}

type Asked = Readonly<SelectionBarRootProps>;

function useDrawn({ count, children }: Pick<Asked, 'count' | 'children'>) {
  const [held, setHeld] = useState({ count, children });
  const shown = count > 0;
  if (shown && held.count !== count) {
    setHeld({ count, children });
  }
  return { shown, parts: sort(shown ? children : held.children) };
}

function useBarState({ size, onClear }: Pick<Asked, 'size' | 'onClear'>) {
  const defaults = useEntryDefaults();
  const [width, setWidth] = useState(0);
  const shell = size ?? defaults.size;
  const compact = width > 0 && width < COMPACT_BELOW;
  const state = useMemo<SelectionBarState>(
    () => ({ size: shell, compact, onClear }),
    [shell, compact, onClear],
  );
  return { state, measure: (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width) };
}

function Arranged({ clear, middle, actions }: Readonly<Omit<Sorted, 'status'>>) {
  const s = useStyles(sDefinition);
  const { compact } = useSelectionBar('Root');
  return (
    <>
      {clear}
      <Box style={compact ? s.stacked : s.middle}>{middle}</Box>
      {actions}
    </>
  );
}

function Root({ label, placement = 'floating', ...asked }: Asked) {
  const s = useStyles(sDefinition);
  const { shown, parts } = useDrawn(asked);
  const { state, measure } = useBarState(asked);
  const fade = useFadeRise(shown);
  const bar = useRef<View>(null);
  const floating = placement === 'floating';
  useSelectionKeys(shown, bar, asked.onClear);
  return (
    <SelectionBarContext value={state}>
      <Announce text={shown ? parts.status : ''} />
      {fade.mounted ? (
        <Box
          onLayout={measure}
          pointerEvents={shown ? 'box-none' : 'none'}
          style={floating ? [s.dock, BOTTOM_DOCK] : s.inline}
        >
          <Animated.View style={fade.style}>
            <FocusRegion>
              <Box
                ref={bar}
                role="group"
                accessibilityLabel={label}
                style={[s.bar, floating ? s.raised : null]}
              >
                <Arranged {...parts} />
              </Box>
            </FocusRegion>
          </Animated.View>
        </Box>
      ) : null}
    </SelectionBarContext>
  );
}

const sDefinition = styles({
  dock: { align: 'center', pt: 12 },
  inline: { self: 'stretch' },
  bar: {
    row: true,
    wrap: true,
    align: 'center',
    gapX: 8,
    gapY: 4,
    p: 8,
    maxW: '100%',
    radius: 'xl',
    bg: 'surface2',
    border: 'borderStrong',
  },
  raised: { shadow: 'pop' },
  middle: { row: true, align: 'center', gap: 4, shrink: 1, minW: 0, pe: 8 },
  stacked: { shrink: 1, minW: 0, pe: 8 },
});

/**
 * The bar that appears while rows are selected: how many, a way to widen the
 * selection to the whole set, what can be done to it, and a way to drop it.
 *
 * ```tsx
 * <SelectionBar.Root count={picked.size} onClear={clear} label="Sélection">
 *   <SelectionBar.Clear label="Tout désélectionner" />
 *   <SelectionBar.Status>4 titres sélectionnés</SelectionBar.Status>
 *   <SelectionBar.SelectAll label="Sélectionner les 1 170 titres" onPress={selectAll} />
 *   <SelectionBar.Actions label="Autres actions">
 *     <SelectionBar.Item icon="radar" tone="accent" label="Suivre" onPress={follow} />
 *     <SelectionBar.Item icon="radar-off" tone="danger" label="Ne plus suivre" onPress={drop} />
 *   </SelectionBar.Actions>
 * </SelectionBar.Root>
 * ```
 */
const SelectionBar = { Root, Clear, Status, SelectAll, Actions, Item };

export type { SelectionBarActionsProps } from './selection-bar-actions.component';
export type {
  SelectionBarItemProps,
  SelectionBarSelectAllProps,
  SelectionBarTone,
} from './selection-bar-parts.component';
export type { SelectionBarPlacement, SelectionBarRootProps };
export { SelectionBar };
