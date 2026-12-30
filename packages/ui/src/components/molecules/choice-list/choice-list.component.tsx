import { type ReactNode, useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { CheckboxFace } from '#ui/components/atoms/checkbox';
import type { IconName } from '#ui/components/atoms/icon';
import { IconWell } from '#ui/components/atoms/icon-well';
import { RadioFace } from '#ui/components/atoms/radio';
import { ListRow, type RowGround } from '#ui/components/molecules/list-row';
import { styles } from '#ui/core';
import { type ControlSize, useEntryDefaults } from '#ui/lib/field/field-shell';
import { sortParts } from '#ui/lib/parts/parts';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import {
  ChoiceContext,
  type ChoiceLayout,
  FACE,
  ItemContext,
  useChoice,
  useItem,
} from './choice-context';
import { ChoiceTile, TileGrid, TileText } from './choice-tile.component';

const CARD_GAP = 12;

interface RootBase {
  /** Names the group to assistive tech: what the choices are choices OF. */
  label: string;
  /** The rows' size, defaulting to the app's (`KitProvider`). */
  size?: ControlSize;
  /** `artwork` (the default) draws the choices as the rows of one
   *  <ListRow.Group>. On a `surface` each choice is a card of its own, and the
   *  chosen one wears the accent: for two or three big choices, not a list. */
  ground?: RowGround;
  /** `tiles` stands the choices side by side, as many to a line as fit, each
   *  <ChoiceList.Media> over its label: for people or covers, known by their
   *  picture. A tile has no `ground` and no `actions`. Defaults to `rows`. */
  layout?: ChoiceLayout;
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

const withOrWithout = (picks: readonly string[], value: string) =>
  picks.includes(value) ? picks.filter((pick) => pick !== value) : [...picks, value];

const holds = (value: string | null | readonly string[], choice: string) =>
  value === null || typeof value === 'string' ? value === choice : value.includes(choice);

function useChoiceState(props: Readonly<ChoiceRootProps>) {
  const { mode = 'single', layout = 'rows', ground = 'artwork', invalid = false, value } = props;
  const defaults = useEntryDefaults();
  const size = props.size ?? defaults.size;
  // Stable, or picking one row draws all of them again.
  const toggle = useStableCallback((choice: string) => {
    if (props.mode === 'multiple') {
      props.onValueChange(withOrWithout(props.value, choice));
    } else {
      props.onValueChange(choice);
    }
  });
  return useMemo(
    () => ({ mode, layout, size, ground, invalid, picked: (v: string) => holds(value, v), toggle }),
    [mode, layout, size, ground, invalid, value, toggle],
  );
}

function Root(props: Readonly<ChoiceRootProps>) {
  const { label, style, children } = props;
  const state = useChoiceState(props);
  return (
    <ChoiceContext value={state}>
      <Box
        gap={CARD_GAP}
        role={state.mode === 'multiple' ? 'group' : 'radiogroup'}
        accessibilityLabel={label}
        style={style}
      >
        <Choices>{children}</Choices>
      </Box>
    </ChoiceContext>
  );
}

function Choices({ children }: Readonly<{ children: ReactNode }>) {
  const { layout, ground, size } = useChoice('Root');
  if (layout === 'tiles') {
    return <TileGrid size={size}>{children}</TileGrid>;
  }
  return ground === 'surface' ? children : <ListRow.Group size={size}>{children}</ListRow.Group>;
}

interface ItemProps {
  value: string;
  disabled?: boolean;
  /** The row: a <ChoiceList.Label>, and a <ChoiceList.Hint> under it. The
   *  label's plain text is also the row's accessible name. A DIRECT
   *  <ChoiceList.Media> leads the row, and the indicator moves to its end; in a
   *  tile it stands over the words and wears a check once chosen. */
  children?: ReactNode;
  /** Trailing controls (an edit or delete button); they keep their own focus. */
  actions?: ReactNode;
}

function Item(props: Readonly<ItemProps>) {
  const { value } = props;
  const { layout, picked } = useChoice('Item');
  const on = picked(value);
  const item = useMemo(() => ({ value, on }), [value, on]);
  return (
    <ItemContext value={item}>
      {layout === 'tiles' ? <TileItem {...props} /> : <RowItem {...props} />}
    </ItemContext>
  );
}

const ROLE = { multiple: 'checkbox', single: 'radio' } as const;

function TileItem({ value, disabled, children }: Readonly<ItemProps>) {
  const { mode, size, toggle } = useChoice('Item');
  const { on } = useItem('Item');
  const [media, words] = sortParts(children, Media);
  return (
    <ChoiceTile
      size={size}
      on={on}
      role={ROLE[mode]}
      disabled={disabled}
      media={media}
      onPress={() => toggle(value)}
    >
      {words}
    </ChoiceTile>
  );
}

function RowItem({ value, disabled, children, actions }: Readonly<ItemProps>) {
  const { mode, size, ground, toggle } = useChoice('Item');
  const { on } = useItem('Item');
  const [[media], rest] = sortParts(children, Media);
  return (
    <ListRow.Root
      size={size}
      ground={ground}
      disabled={disabled}
      role={ROLE[mode]}
      checked={on}
      chosen={on && ground === 'surface'}
      chevron={false}
      onPress={() => toggle(value)}
      style={disabled ? s.disabled : null}
    >
      <ListRow.Leading>{media ?? <Indicator />}</ListRow.Leading>
      {rest}
      <ListRow.Trailing>
        {actions}
        {media ? <Indicator /> : null}
      </ListRow.Trailing>
    </ListRow.Root>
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

interface WordsProps {
  children: ReactNode;
}

/** The choice's title, on two lines at most. */
const Label = ({ children }: Readonly<WordsProps>) => <Words part="Label">{children}</Words>;

/** The quieter second line: the fact that settles the choice, in full. */
const Hint = ({ children }: Readonly<WordsProps>) => <Words part="Hint">{children}</Words>;

function Words({ part, children }: Readonly<WordsProps & { part: 'Label' | 'Hint' }>) {
  const { layout, size } = useChoice(part);
  if (layout === 'tiles') {
    return (
      <TileText part={part} size={size}>
        {children}
      </TileText>
    );
  }
  const Line = ListRow[part];
  return <Line>{children}</Line>;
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

const s = styles({
  disabled: { opacity: 0.5 },
});

/** A list whose rows ARE the control: pick one (radio) or several (checkbox). Each
 *  Item composes <ListRow>, so the whole row is one D-pad stop, and the ROW carries
 *  `radio`/`checkbox` with its state to assistive tech. `layout="tiles"` stands
 *  the same choices side by side, each under its picture. */
const ChoiceList = { Root, Item, Media, Indicator, Label, Hint };

export type {
  ChoiceLayout,
  ChoiceMediaProps,
  ChoiceRootProps,
  ItemProps as ChoiceItemProps,
  MultipleRootProps,
  SingleRootProps,
};
export { ChoiceList };
