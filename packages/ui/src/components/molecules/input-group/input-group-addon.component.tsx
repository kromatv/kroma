import { Children, isValidElement, type ReactNode, useMemo } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { type BoxStyleProps, sharedStyle, styles, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import {
  type AddonAlign,
  AddonContext,
  INSET,
  type InputGroupContext,
  useInputGroup,
} from './input-group-context';

interface AddonProps {
  /** Where it sits, not where it is written. */
  align?: AddonAlign;
  /** A hairline between a block addon and the entry. */
  divider?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

// One provider per slot, each memoising its own value: the slot is built inside
// a map, so the value cannot be hoisted to a hook in Addon, and rebuilding it
// every render would re-render every control in the addon for nothing.
function AddonSlotProvider({
  align,
  edge,
  children,
}: Readonly<{ align: AddonAlign; edge: boolean; children: ReactNode }>) {
  const value = useMemo(() => ({ align, edge }), [align, edge]);
  return <AddonContext value={value}>{children}</AddonContext>;
}

function slotsOf(children: ReactNode, align: AddonAlign) {
  const items = Children.toArray(children);
  const edgeAt = edgeIndex(align, items.length);
  return items.map((child, index) => (
    <AddonSlotProvider key={slotKey(child, index)} align={align} edge={index === edgeAt}>
      {child}
    </AddonSlotProvider>
  ));
}

// py, not px, against the shell's edge: an addon holds glyphs and chips, which
// sit as far from their edge as from the top and bottom, matching <TextField>'s
// own icon well.
function shapeOf(align: AddonAlign, { height, py }: InputGroupContext['metrics']): BoxStyleProps {
  const across = { row: true, align: 'center', gap: 8 } as const;
  if (align.startsWith('block')) {
    return { ...across, ps: py, pe: py, py: INSET, minH: height };
  }
  const [ps, pe] = align === 'inline-end' ? [0, py] : [py, 0];
  return { ...across, ps, pe, py: 0 };
}

const RULES = { 'block-start': 'ruleBelow', 'block-end': 'ruleAbove' } as const;

type CoatProps = Pick<AddonProps, 'divider' | 'style' | 'children'>;

function BlockAddon({
  align,
  divider,
  style,
  children,
}: Readonly<CoatProps & { align: keyof typeof RULES }>) {
  const s = useStyles(sDefinition);
  const { metrics } = useInputGroup('Addon');
  const rule = divider ? s[RULES[align]] : null;
  return (
    <Box {...shapeOf(align, metrics)} style={[s.blockAddon, rule, style]}>
      {slotsOf(children, align)}
    </Box>
  );
}

// The addon IS the pressable: a press anywhere on it puts the caret in the
// control, and a box inside it would only be the same rectangle again. Never a
// tab stop, though: it holds decoration, and the entry it defers to is the next
// stop anyway. Controls inside it keep their own focus.
function InlineAddon({
  align,
  onPress,
  style,
  children,
}: Readonly<AddonProps & { align: AddonAlign }>) {
  const scope = useStyleScope();
  const { metrics, focusControl } = useInputGroup('Addon');
  const shape = shapeOf(align, metrics);
  const press = () => {
    onPress?.();
    focusControl();
  };
  return (
    <Pressable
      tabIndex={-1}
      onPress={press}
      style={[sharedStyle(`input-group:addon:${JSON.stringify(shape)}`, shape, scope), style]}
    >
      {slotsOf(children, align)}
    </Pressable>
  );
}

function Addon({ align = 'inline-start', ...addon }: Readonly<AddonProps>) {
  return align === 'block-start' || align === 'block-end' ? (
    <BlockAddon {...addon} align={align} />
  ) : (
    <InlineAddon {...addon} align={align} />
  );
}

function edgeIndex(align: AddonAlign, count: number): number {
  if (align === 'inline-start') {
    return 0;
  }
  if (align === 'inline-end') {
    return count - 1;
  }
  return -1;
}

function slotKey(child: ReactNode, index: number): string {
  return isValidElement(child) && child.key !== null ? child.key : `slot-${index}`;
}

const sDefinition = styles({
  blockAddon: { w: '100%' },
  ruleBelow: { border: 'border', borderWidth: 0, borderBottomWidth: 1 },
  ruleAbove: { border: 'border', borderWidth: 0, borderTopWidth: 1 },
});

export type { AddonProps };
export { Addon };
