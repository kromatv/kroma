import { type ReactNode, useMemo } from 'react';
import { Box } from '#ui/components/atoms/box';
import type { IconName } from '#ui/components/atoms/icon';
import { IconButton, type IconButtonProps } from '#ui/components/atoms/icon-button';
import { Text } from '#ui/components/atoms/text';
import { Popover } from '#ui/components/organisms/popover';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import {
  type ChangeDetails,
  type ControlOf,
  defineControl,
  typed,
  useControl,
} from '#ui/lib/control';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { FocusRegion } from '#ui/lib/focus/focus-scope.component';
import { partContext } from '#ui/lib/parts/part-context';
import { partsOf, sortParts } from '#ui/lib/parts/parts';
import type { SurfacePresentation } from '#ui/lib/surface/surface-presentation.hook';

const reactionPickerControl = defineControl('reaction-picker', {
  state: { value: typed<string | null>(null), open: false },
  actions: {
    choose: ({ value }, item: string) => ({ value: value === item ? null : item, open: false }),
  },
});

interface ReactionPickerItemProps {
  value: string;
  /** The glyph. Omit it and pass `children` instead for a drawn face. */
  icon?: IconName;
  /** The glyph while it is the one chosen, on the item and on the trigger.
   *  Defaults to `icon`. */
  activeIcon?: IconName;
  /** Names the item, and is drawn under a glyph. A face is drawn alone. */
  label: string;
  /** A drawn face (a <ReactionFace>) in place of the glyph: on no fill, with
   *  no label under it, growing under the pointer and the focus the way a
   *  bar of reactions does. The trigger wears it once it is chosen. */
  children?: ReactNode;
}

type ReactionPickerState = Pick<ControlOf<typeof reactionPickerControl>, 'value' | 'choose'> & {
  label: string;
  chosen: ReactionPickerItemProps | undefined;
  entry: string | undefined;
};

const [Context, useReactionPicker] = partContext<ReactionPickerState>('ReactionPicker.Root');

const ITEM_WIDTH = { base: 80, tv: 160 } as const;
const ITEM_DIAMETER = { base: undefined, tv: 84 } as const;
const ITEM_GAP = 8;
const FACE_BOX = 44;
const FACE_GAP = 4;
const FACE_GROWS = 1.35;

const sDefinition = styles({
  row: { row: true, align: 'flex-start', gap: ITEM_GAP },
  faces: { row: true, center: true, gap: FACE_GAP },
  item: { flex: true, minW: 0, align: 'center', gap: 12 },
});

type Reach = keyof typeof ITEM_WIDTH;

function useReach(): Reach {
  return useEntryDefaults().size === 'tv' ? 'tv' : 'base';
}

function rowOf(items: readonly { props: ReactionPickerItemProps }[], reach: Reach) {
  const faces = items.some((item) => item.props.children !== undefined);
  const [each, gap] = faces ? [FACE_BOX, FACE_GAP] : [ITEM_WIDTH[reach], ITEM_GAP];
  return { faces, width: items.length * (each + gap) - gap };
}

interface ReactionPickerRootProps {
  /** Names the trigger and the popup. The trigger adds the label of the item
   *  chosen. */
  label: string;
  /** The `value` of the item chosen, or null while none is. Present: you own it. */
  value?: string | null;
  defaultValue?: string | null;
  /** Runs with null when the item chosen is pressed again. */
  onValueChange?: (next: string | null, details: ChangeDetails) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean, details: ChangeDetails) => void;
  /** Where the items appear: `auto` (the default) asks the shell, and then the
   *  platform - a dialog under a D-pad, a panel beside the trigger under a
   *  pointer. Naming one overrides both. */
  presentation?: SurfacePresentation;
  /** A <ReactionPicker.Trigger> and the <ReactionPicker.Item>s. Only DIRECT
   *  children are collected as items. */
  children: ReactNode;
}

function Root({
  label,
  presentation = 'auto',
  children,
  ...props
}: Readonly<ReactionPickerRootProps>) {
  const s = useStyles(sDefinition);
  const [{ value, open, choose, setOpen }] = useControl(reactionPickerControl, props);
  const [items, rest] = sortParts(children, Item);
  const parts = partsOf(children, Item);
  const { faces, width } = rowOf(parts, useReach());
  const chosen = parts.find((item) => item.props.value === value)?.props;
  const entry = chosen?.value ?? parts[0]?.props.value;
  const state = useMemo<ReactionPickerState>(
    () => ({ value, choose, label, chosen, entry }),
    [value, choose, label, chosen, entry],
  );
  return (
    <Context value={state}>
      <Popover.Root label={label} open={open} onOpenChange={setOpen} presentation={presentation}>
        {rest}
        <Popover.Popup width={width}>
          <Context value={state}>
            <FocusRegion style={faces ? s.faces : s.row}>{items}</FocusRegion>
          </Context>
        </Popover.Popup>
      </Popover.Root>
    </Context>
  );
}

interface ReactionPickerTriggerProps extends Omit<
  IconButtonProps,
  'icon' | 'active' | 'pressed' | 'expanded' | 'label' | 'onPress' | 'asChild' | 'children'
> {
  /** The glyph while nothing is chosen. The chosen item's glyph takes its place. */
  icon: IconName;
}

/** The round button that opens the items. It wears the chosen item's glyph or
 *  face, in the accent, and reads the Root's label with that item's. */
function Trigger({ icon, ...button }: Readonly<ReactionPickerTriggerProps>) {
  const { label, chosen } = useReactionPicker('Trigger');
  return (
    <Popover.Trigger asChild>
      <IconButton
        {...button}
        icon={chosen?.activeIcon ?? chosen?.icon ?? icon}
        active={chosen !== undefined}
        label={chosen ? `${label}: ${chosen.label}` : label}
      >
        {chosen?.children}
      </IconButton>
    </Popover.Trigger>
  );
}

/** One reaction: a round button with its label under it, or a drawn face on
 *  its own. Pressing it chooses it in place of another and closes the popup;
 *  pressing the one chosen takes it back. */
function useItemButton({ value, label }: Pick<ReactionPickerItemProps, 'value' | 'label'>) {
  const picker = useReactionPicker('Item');
  const chosen = picker.value === value;
  return {
    active: chosen,
    pressed: chosen,
    autoFocus: picker.entry === value,
    label,
    onPress: () => picker.choose(value),
  };
}

function Item({ value, icon, activeIcon, label, children }: Readonly<ReactionPickerItemProps>) {
  const s = useStyles(sDefinition);
  const button = useItemButton({ value, label });
  const reach = useReach();
  const chosen = button.active;
  if (children !== undefined) {
    return (
      <IconButton {...button} variant="ghost" diameter={FACE_BOX} focusScale={FACE_GROWS}>
        {children}
      </IconButton>
    );
  }
  return (
    <Box style={s.item}>
      <IconButton
        {...button}
        icon={chosen ? (activeIcon ?? icon) : icon}
        diameter={ITEM_DIAMETER[reach]}
      />
      <Text
        variant={reach === 'tv' ? 'metaTv' : 'meta'}
        textAlign="center"
        color={chosen ? 'accentText' : 'textMuted'}
        aria-hidden
      >
        {label}
      </Text>
    </Box>
  );
}

/**
 * One round button that holds one reaction out of a few, and opens them to
 * change it: not for me, like, love. Choosing one replaces the last, and
 * choosing it again takes it back.
 *
 * ```tsx
 * <ReactionPicker.Root label="Rate" value={reaction} onValueChange={setReaction}>
 *   <ReactionPicker.Trigger icon="thumb-up" />
 *   <ReactionPicker.Item value="not-for-me" icon="thumb-down" label="Not for me" />
 *   <ReactionPicker.Item value="like" icon="thumb-up" label="Like" />
 *   <ReactionPicker.Item value="love" icon="heart" label="Love" />
 * </ReactionPicker.Root>
 * ```
 */
const ReactionPicker = { Root, Trigger, Item };

export type { ReactionPickerItemProps, ReactionPickerRootProps, ReactionPickerTriggerProps };
export { ReactionPicker };
