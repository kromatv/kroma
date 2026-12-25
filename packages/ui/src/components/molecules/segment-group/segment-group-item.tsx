import { type StyleDecl, sharedStyle, style, svFor, useStyleScope } from '#ui/core';
import { typeSpec as textRoles } from '#ui/core/tokens';
// One segment: a radio in the group's row, and the shell it is drawn in.

import type { ReactNode } from 'react';
import type { LayoutChangeEvent, View } from 'react-native';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';

import { bySize, CONTROL } from '#ui/lib/field/field-shell';
import { nameOf } from '#ui/lib/a11y/name-of';
import { partContext } from '#ui/lib/parts/part-context';
import { GROUP_PAD, segmentRadius, useSegmentGroup } from './segment-group-context';

// A segment is a control in the same family as an entry: the shell's own
// padding and type, with the corner stepped in so the pill's inner radius
// nests inside the group's (see lib/field-shell).
const segmentGroupVariants = svFor<{ root: StyleDecl; label: StyleDecl; hint: StyleDecl }>()({
  slots: {
    root: {
      row: true,
      center: true,
      gap: 7,
      ':hover': { bg: 'tint/8' },
      ':press': { bg: 'tint/14' },
    },
    label: { font: 'ui', fontWeight: '600', color: 'text/75' },
    hint: { font: 'ui', fontSize: textRoles.overline.size, color: 'textDim' },
  },
  variants: {
    size: bySize((m) => ({
      root: { px: m.px, py: m.py - GROUP_PAD, minH: m.line },
      label: { fontSize: m.fontSize, lineHeight: m.line },
    })),
    active: {
      true: {
        root: { ':hover': { bg: 'transparent' }, ':press': { bg: 'transparent' } },
        label: { color: 'accentText' },
      },
    },
  },
  defaults: { size: 'md', active: false },
});

const [ItemContext, useSegmentItem] =
  partContext<ReturnType<typeof segmentGroupVariants>>('SegmentGroup.Item');

interface ItemProps {
  value: string;
  /** Names the segment to assistive tech. It draws NOTHING: the drawn title is
   *  <SegmentGroup.Label>, whose plain text already names the segment. Reach
   *  for it only where the children carry no text a reader could use: a
   *  glyph-only segment, or a count spoken in another form than it is drawn. */
  label?: string;
  /** Leading glyph. A segment with no <SegmentGroup.Label> is the glyph alone,
   *  and `label` carries its name. */
  icon?: IconName;
  disabled?: boolean;
  children?: ReactNode;
}

function Item({ value, label, icon, disabled, children }: Readonly<ItemProps>) {
  const scope = useStyleScope();

  const { value: picked, select, size, stretch, report, tabStop, mount } = useSegmentGroup('Item');
  const active = value === picked;
  const glyph = Math.round(CONTROL[size].fontSize * 1.2);
  const corner = sharedStyle(
    `segment:corner:${size}`,
    { radius: segmentRadius(size, scope) },
    scope,
  );
  const slots = segmentGroupVariants({ size, active });
  const keep = (view: View | null) => mount(value, view);
  return (
    <ItemContext value={slots}>
      <Focusable
        ref={keep}
        role="radio"
        checked={active}
        tabbable={value === tabStop}
        label={label ?? nameOf(children)}
        disabled={disabled}
        onPress={() => select(value)}
        onLayout={(event: LayoutChangeEvent) => {
          // Copied, never kept: React Native pools the layout event, so a stored
          // reference is one object shared by every segment.
          const { x, width } = event.nativeEvent.layout;
          report(value, { x, width });
        }}
        sv={segmentGroupVariants}
        vars={{ size, active }}
        style={stretch ? [SEGMENT_GROW, SEGMENT_INSET[size], corner] : corner}
      >
        {icon ? <Icon name={icon} size={glyph} color={active ? 'accentText' : 'text/75'} /> : null}
        {children}
      </Focusable>
    </ItemContext>
  );
}

/** The segment's drawn title; its plain text is the segment's accessible name. */
function Label({ children }: Readonly<{ children: ReactNode }>) {
  const slots = useSegmentItem('Label');
  return (
    <Text lines={1} style={[slots.label, SHRINK]}>
      {children}
    </Text>
  );
}

/** The quieter word beside the label: the fact that settles the choice. */
function Hint({ children }: Readonly<{ children: ReactNode }>) {
  const slots = useSegmentItem('Hint');
  return <Text style={slots.hint}>{children}</Text>;
}

const SEGMENT_GROW = style({ grow: 1, shrink: 1, basis: 'auto', minW: 0 });
const SEGMENT_INSET = bySize(({ px }) => style({ px: Math.round(px / 2) }));
const SHRINK = style({ shrink: 1, minW: 0 });

export { Hint, Item, Label, segmentGroupVariants };
