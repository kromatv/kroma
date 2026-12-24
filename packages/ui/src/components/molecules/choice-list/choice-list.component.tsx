import { type ReactNode, useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { CheckboxFace, type CheckboxSize } from '#ui/components/atoms/checkbox';
import type { IconName } from '#ui/components/atoms/icon';
import { IconWell } from '#ui/components/atoms/icon-well';
import { RadioFace } from '#ui/components/atoms/radio';
import { Text } from '#ui/components/atoms/text';
import { ListRow, type RowGround } from '#ui/components/molecules/list-row';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { partContext } from '#ui/lib/parts/part-context';
import { sortParts } from '#ui/lib/parts/parts';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';

const CARD_GAP = 12;
const FACE: Record<ControlSize, CheckboxSize> = { sm: 'sm', md: 'sm', tv: 'tv' };

interface ChoiceContext {
  mode: 'single' | 'multiple';
  size: ControlSize;
  ground: RowGround;
  invalid: boolean;
  picked: (value: string) => boolean;
  toggle: (value: string) => void;
}

const [Context, useChoice] = partContext<ChoiceContext>('ChoiceList.Root');

// One item's own value, so the parts under it need no prop of their own.
const [ItemContext, useItem] = partContext<{ value: string; on: boolean }>('ChoiceList.Item');

interface RootBase {
  /** Names the group to assistive tech: what the choices are choices OF. */
  label: string;
  /** The rows' size, defaulting to the app's (`KitProvider`). */
  size?: ControlSize;
  /** `artwork` (the default) draws the choices as the rows of one
   *  <ListRow.Group>. On a `surface` each choice is a card of its own, and the
   *  chosen one wears the accent: for two or three big choices, not a list. */
  ground?: RowGround;
  /** Draws every row's indicator with the danger edge of a field in error. */
  invalid?: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

interface SingleRootProps extends RootBase {
  mode?: 'single';
  value: string | null;
  onValueChange: (next: string) => void;
}

interface MultipleRootProps extends RootBase {
  mode: 'multiple';
  value: readonly string[];
  onValueChange: (next: string[]) => void;
}

type ChoiceRootProps = SingleRootProps | MultipleRootProps;

function Root(props: Readonly<ChoiceRootProps>) {
  const { label, size: asked, ground = 'artwork', invalid = false, style, children } = props;
  const defaults = useEntryDefaults();
  const size = asked ?? defaults.size;
  const many = props.mode === 'multiple';
  const value = props.value;
  const onValueChange = props.onValueChange;

  // Stable, because it is every row's `onPress`: rebuilt with the rest of the
  // context, picking one row re-rendered all of them.
  const toggle = useStableCallback((v: string) => {
    if (!many) {
      (onValueChange as (next: string) => void)(v);
      return;
    }
    const current = value as readonly string[];
    (onValueChange as (next: string[]) => void)(
      current.includes(v) ? current.filter((x) => x !== v) : [...current, v],
    );
  });

  const ctx = useMemo<ChoiceContext>(
    () => ({
      mode: many ? 'multiple' : 'single',
      size,
      ground,
      invalid,
      picked: (v) => (many ? (value as readonly string[]).includes(v) : value === v),
      toggle,
    }),
    [many, size, ground, invalid, value, toggle],
  );

  return (
    <Context value={ctx}>
      <Box
        gap={CARD_GAP}
        // `radiogroup` is the one-of-N contract; a set of checkboxes is a
        // plain labelled group, because each row answers on its own.
        role={many ? 'group' : 'radiogroup'}
        accessibilityLabel={label}
        style={style}
      >
        {ground === 'surface' ? children : <ListRow.Group size={size}>{children}</ListRow.Group>}
      </Box>
    </Context>
  );
}

interface ItemProps {
  value: string;
  disabled?: boolean;
  /** The row: a <ChoiceList.Label>, and a <ChoiceList.Hint> under it. The
   *  label's plain text is also the row's accessible name. A DIRECT
   *  <ChoiceList.Media> leads the row, and the indicator moves to its end. */
  children?: ReactNode;
  /** Trailing controls (an edit or delete button); they keep their own focus. */
  actions?: ReactNode;
}

function Item({ value, disabled, children, actions }: Readonly<ItemProps>) {
  const s = useStyles(sDefinition);
  const { mode, size, ground, picked, toggle } = useChoice('Item');
  const on = picked(value);
  const item = useMemo(() => ({ value, on }), [value, on]);
  const [[media], rest] = sortParts(children, Media);
  return (
    <ItemContext value={item}>
      <ListRow.Root
        size={size}
        ground={ground}
        disabled={disabled}
        role={mode === 'multiple' ? 'checkbox' : 'radio'}
        checked={on}
        chevron={false}
        onPress={() => toggle(value)}
        style={[on && ground === 'surface' ? s.chosen : null, disabled ? s.disabled : null]}
      >
        <ListRow.Leading>{media ?? <Indicator />}</ListRow.Leading>
        {rest}
        <ListRow.Trailing>
          {actions}
          {media ? <Indicator /> : null}
        </ListRow.Trailing>
      </ListRow.Root>
    </ItemContext>
  );
}

/** The checkbox or radio face. Rendered for you by <Item>; name it yourself
 *  only when the row's arrangement puts it somewhere else. */
function Indicator() {
  const { mode, size, invalid } = useChoice('Indicator');
  const { on } = useItem('Indicator');
  return mode === 'multiple' ? (
    <CheckboxFace checked={on} size={FACE[size]} invalid={invalid} />
  ) : (
    <RadioFace checked={on} size={FACE[size]} invalid={invalid} />
  );
}

/** The row's title, on two lines at most. */
function Label({ children }: Readonly<{ children: ReactNode }>) {
  const { size } = useChoice('Label');
  return (
    <Text variant={size === 'tv' ? 'title' : 'label'} lines={2}>
      {children}
    </Text>
  );
}

/** The quieter second line: the fact that settles the choice, in full. */
function Hint({ children }: Readonly<{ children: ReactNode }>) {
  const { size } = useChoice('Hint');
  return (
    <Text variant={size === 'tv' ? 'body' : 'meta'} color="textDim">
      {children}
    </Text>
  );
}

interface ChoiceMediaProps {
  /** A glyph, sunk into the kit's icon well. Media that is not a glyph, such
   *  as a logo, goes in as children instead. */
  name?: IconName;
  children?: ReactNode;
}

/** The mark that stands for the choice: a glyph, a logo, a poster. */
function Media({ name, children }: Readonly<ChoiceMediaProps>) {
  const { size } = useChoice('Media');
  if (name) {
    return <IconWell name={name} size={FACE[size]} />;
  }
  return <>{children}</>;
}

const sDefinition = styles({
  chosen: { bg: 'accentSoft', border: 'accent' },
  disabled: { opacity: 0.5 },
});

/** A list whose rows ARE the control: pick one (radio) or several (checkbox). Each
 *  Item composes <ListRow>, so the whole row is one D-pad stop, and the ROW carries
 *  `radio`/`checkbox` with its state to assistive tech. */
const ChoiceList = { Root, Item, Media, Indicator, Label, Hint };

export type {
  ChoiceMediaProps,
  ChoiceRootProps,
  ItemProps as ChoiceItemProps,
  MultipleRootProps,
  SingleRootProps,
};
export { ChoiceList };
