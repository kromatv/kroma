import { type ReactNode, useMemo } from 'react';
import { Box } from '#ui/components/atoms/box';
import { ChosenFrame, Focusable, type FocusableProps } from '#ui/components/atoms/focusable';
import { Grid } from '#ui/components/atoms/grid';
import { Icon } from '#ui/components/atoms/icon';
import { Img, MovingArt } from '#ui/components/atoms/img';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import {
  type ChangeDetails,
  type ControlOf,
  defineControl,
  typed,
  useControl,
} from '#ui/lib/control';
import { type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { partContext } from '#ui/lib/parts/part-context';
import { sortParts } from '#ui/lib/parts/parts';

const avatarPickerControl = defineControl('avatar-picker', {
  state: { value: typed<string | null>(null) },
  actions: { choose: (_, value: string) => ({ value }) },
});

type AvatarPickerState = Pick<ControlOf<typeof avatarPickerControl>, 'value' | 'choose'> & {
  size: ControlSize;
  aspect: number;
};

const [Context, useAvatarPicker] = partContext<AvatarPickerState>('AvatarPicker.Root');

const RADIO = 'radio';

interface Measures {
  tile: number;
  gap: number;
  check: number;
}

const COMPACT: Measures = { tile: 72, gap: 12, check: 22 };

const MEASURES: Record<ControlSize, Measures> = {
  sm: COMPACT,
  md: COMPACT,
  tv: { tile: 132, gap: 20, check: 34 },
};

const s = styles({
  tile: { radius: 'xl' },
  art: { radius: 'xl', overflow: 'hidden', bg: 'tint/6' },
  check: { absolute: true, end: 6, bottom: 6, center: true, radius: 'circle', bg: 'accent' },
});

interface AvatarPickerRootProps {
  /** Names the set to assistive tech: what is being chosen. */
  label: string;
  /** The `value` of the avatar chosen, or null while none is. Present: you own it. */
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (next: string | null, details: ChangeDetails) => void;
  /** The tiles' size, defaulting to the app's (`KitProvider`). */
  size?: ControlSize;
  /** The pictures' width over their height. Defaults to 1, a square. */
  aspect?: number;
  children: ReactNode;
}

function Root(props: Readonly<AvatarPickerRootProps>) {
  const { label, size: asked, aspect = 1, children, ...choice } = props;
  const defaults = useEntryDefaults();
  const size = asked ?? defaults.size;
  const [{ value, choose }] = useControl(avatarPickerControl, choice);
  const state = useMemo(() => ({ value, choose, size, aspect }), [value, choose, size, aspect]);
  return (
    <Context value={state}>
      <Box role="radiogroup" accessibilityLabel={label} gap={size === 'tv' ? 36 : 24}>
        {children}
      </Box>
    </Context>
  );
}

interface AvatarPickerGroupProps {
  /** An `<AvatarPicker.GroupLabel>`, then the `<AvatarPicker.Item>`s it is over. */
  children: ReactNode;
}

/** Avatars that go together, in lines of as many as the room allows. */
function Group({ children }: Readonly<AvatarPickerGroupProps>) {
  const { size, aspect } = useAvatarPicker('Group');
  const { tile, gap } = MEASURES[size];
  const [label, items] = sortParts(children, GroupLabel);
  return (
    <Box gap={gap}>
      {label}
      <Grid min={tile * aspect} gap={gap}>
        {items}
      </Grid>
    </Box>
  );
}

function GroupLabel({ children }: Readonly<{ children: ReactNode }>) {
  const { size } = useAvatarPicker('GroupLabel');
  return <Text variant={size === 'tv' ? 'headingTv' : 'cardTitle'}>{children}</Text>;
}

interface AvatarPickerItemProps extends Pick<
  FocusableProps,
  'autoFocus' | 'focusHandle' | 'onFocus'
> {
  value: string;
  /** What the avatar is called, which only assistive tech reads. */
  label: string;
  /** The still picture. */
  src?: string | null;
  /** The same picture moving: played under the pointer and the focus, and for as
   *  long as the avatar is the one chosen. */
  motion?: string | null;
  /** Drawn in place of `src`: a picture the app carries, which has no address. */
  children?: ReactNode;
}

/** One avatar: a picture, and the whole of it is the control. */
function Item(props: Readonly<AvatarPickerItemProps>) {
  const { value, label, src = null, motion, children, ...focus } = props;
  const picker = useAvatarPicker('Item');
  const chosen = picker.value === value;
  return (
    <Focusable
      {...focus}
      role={RADIO}
      checked={chosen}
      label={label}
      focusScale={1.06}
      style={s.tile}
      onPress={() => picker.choose(value)}
    >
      <Box aspect={picker.aspect} style={s.art}>
        {children ?? <Img src={src} radius="xl" fill opaque />}
        {motion ? <MovingArt src={motion} radius="xl" playing={chosen || undefined} /> : null}
        {chosen ? <Indicator /> : null}
      </Box>
    </Focusable>
  );
}

function Indicator() {
  const { size } = useAvatarPicker('Item');
  const side = MEASURES[size].check;
  return (
    <>
      <ChosenFrame radius="xl" />
      <Box w={side} h={side} style={s.check}>
        <Icon name="check" size={Math.round(side * 0.66)} thickness={3} color="accentInk" />
      </Box>
    </>
  );
}

/**
 * Drawn pictures to choose one from, in titled groups: a person picks who they
 * are on the server. The one pointed at, focused or chosen moves.
 *
 * ```tsx
 * <AvatarPicker.Root label="Your picture" value={avatar} onValueChange={setAvatar}>
 *   <AvatarPicker.Group>
 *     <AvatarPicker.GroupLabel>Say hello</AvatarPicker.GroupLabel>
 *     <AvatarPicker.Item value="wave" src={wave} motion={waving} label="Say hello, 1" />
 *   </AvatarPicker.Group>
 * </AvatarPicker.Root>
 * ```
 */
const AvatarPicker = { Root, Group, GroupLabel, Item };

export type { AvatarPickerGroupProps, AvatarPickerItemProps, AvatarPickerRootProps };
export { AvatarPicker };
