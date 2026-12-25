import type { ReactNode } from 'react';
import { ScrollView, type StyleProp, type ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { style, useStyleScope } from '#ui/core';
import { CONTROL, type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { RingScope } from '#ui/lib/focus-ring/ring-scope.component';
import { partsOf } from '#ui/lib/parts/parts';
import { Context, GROUP_PAD, segmentRadius } from './segment-group-context';
import { Hint, Item, Label } from './segment-group-item';
import { SegmentGroupThumb } from './segment-group-thumb.component';
import { segmentOrder } from './segment-order';
import { useSegmentKeys, useThumbBox } from './use-segments.hook';

interface RootProps<T extends string> {
  value: T;
  onValueChange: (next: T) => void;
  /** Accessible name of the group: what the segments are segments OF. */
  label?: string;
  /** The control shell's size; see <TextField>. */
  size?: ControlSize;
  /** Fill the width, the segments sharing the room their labels leave, instead
   *  of hugging them. For a control that names the MODE of the screen under it
   *  rather than a value in a form: a pill floating mid-page reads as
   *  unanchored, and a full-width bar reads as the thing the page is currently
   *  showing. */
  stretch?: boolean;
  /** The group's segments. Only a DIRECT <SegmentGroup.Item> child joins the
   *  arrow-key order, so an Item is never wrapped. */
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

const SCROLLER = style({ grow: 0, shrink: 1, maxW: '100%' });

function Track({ stretch, children }: Readonly<{ stretch: boolean; children: ReactNode }>) {
  const track = <FocusRegion>{children}</FocusRegion>;
  return stretch ? (
    track
  ) : (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={SCROLLER}>
      {track}
    </ScrollView>
  );
}

function Root<T extends string>({
  value,
  onValueChange,
  label,
  size,
  stretch = false,
  children,
  style: placement,
}: Readonly<RootProps<T>>) {
  const scope = useStyleScope();
  const entryDefaults = useEntryDefaults();
  const shell = size ?? entryDefaults.size;
  const { thumb, report } = useThumbBox(value);
  const select = (next: string) => onValueChange(next as T);
  const segments = segmentOrder(partsOf(children, Item).map(({ props }) => props));
  const { mount, onKeyDown, tabStop } = useSegmentKeys({ segments, value, select });
  return (
    <Context value={{ value, select, size: shell, stretch, report, tabStop, mount }}>
      <RingScope placement="inside">
        <Track stretch={stretch}>
          <Box
            row
            self={stretch ? 'stretch' : 'flex-start'}
            gap={GROUP_PAD}
            p={GROUP_PAD}
            radius={CONTROL[shell].radius}
            border="borderStrong"
            bg="surface2"
            accessibilityRole="radiogroup"
            accessibilityLabel={label}
            onKeyDown={onKeyDown}
            style={placement}
          >
            <SegmentGroupThumb at={thumb} radius={segmentRadius(shell, scope)} />
            {children}
          </Box>
        </Track>
      </RingScope>
    </Context>
  );
}

/** One selected option among a few. A radio group to assistive tech: each
 *  segment is a radio, and the arrow keys move the selection. */
const SegmentGroup = { Root, Item, Label, Hint };

export type { RootProps as SegmentGroupRootProps };
export { SegmentGroup };
