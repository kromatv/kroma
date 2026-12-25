import { Children, isValidElement, type ReactNode, useMemo } from 'react';
import { Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { type BoxStyleProps, sharedStyle, styles, useStyleScope } from '#ui/core';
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
  const { metrics } = useInputGroup('Addon');
  const rule = divider ? s[RULES[align]] : null;
  return (
    <Box {...shapeOf(align, metrics)} style={[s.blockAddon, rule, style]}>
      {slotsOf(children, align)}
    </Box>
  );
}

// The addon is the pressable, so a press anywhere on it puts the caret in the control. Never a tab
// stop: the entry is the next one.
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

const s = styles({
  blockAddon: { w: '100%' },
  ruleBelow: { border: 'border', borderWidth: 0, borderBottomWidth: 1 },
  ruleAbove: { border: 'border', borderWidth: 0, borderTopWidth: 1 },
});

export type { AddonProps };
export { Addon };
