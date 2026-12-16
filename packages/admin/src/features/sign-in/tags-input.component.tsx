import {
  Chip,
  Icon,
  type IconName,
  InputGroup,
  sharedStyle,
  styles,
  useControlMetrics,
  useStyleScope,
  useStyles,
} from '@kromatv/ui/kit';
import { type ReactNode, useRef, useState } from 'react';
import type { StyleProp, TextInput, TextStyle, ViewStyle } from 'react-native';
import { cutTags, withTags } from '#admin/features/sign-in/tags';

const ENTRY_MIN = 96;

const sDefinition = styles({
  shell: { flexWrap: 'wrap', rowGap: 0 },
  head: { ps: 0 },
  tag: { ps: 0, py: 6 },
});

interface TagsInputProps {
  label: string;
  value: readonly string[];
  onValueChange: (next: string[]) => void;
  placeholder?: string;
  icon?: IconName;
  separators?: string;
  textStyle?: StyleProp<TextStyle>;
}

type Draft = Pick<TagsInputProps, 'value' | 'onValueChange'> & { separators: string };

function useTagDraft({ value, onValueChange, separators }: Draft) {
  const [draft, setDraft] = useState('');
  const add = (names: readonly string[]) => {
    const next = withTags(value, names);
    if (next.length !== value.length) {
      onValueChange(next);
    }
  };
  const type = (text: string) => {
    const { closed, rest } = cutTags(text, separators);
    if (closed.length > 0) {
      add(closed);
    }
    setDraft(rest);
  };
  const close = () => {
    add([draft]);
    setDraft('');
  };
  return { draft, type, close };
}

type Focus = Pick<TagsInputProps, 'value' | 'onValueChange'> & { close: () => void };

function useTagFocus({ value, onValueChange, close }: Focus) {
  const entry = useRef<TextInput>(null);
  const entered = useRef(false);
  const enter = () => {
    entered.current = true;
    close();
  };
  const remove = (tag: string) => {
    onValueChange(value.filter((kept) => kept !== tag));
    entry.current?.focus();
  };
  const leave = () => {
    if (entered.current) {
      entered.current = false;
      entry.current?.focus();
      return;
    }
    close();
  };
  return { entry, enter, remove, leave };
}

interface Addons {
  icon: IconName | undefined;
  value: readonly string[];
  onRemove: (tag: string) => void;
  s: { head: StyleProp<ViewStyle>; tag: StyleProp<ViewStyle> };
}

function addonsOf({ icon, value, onRemove, s }: Addons): ReactNode[] {
  const head = icon ? (
    <InputGroup.Addon key="icon" style={s.head}>
      <Icon name={icon} size={18} color="textDim" />
    </InputGroup.Addon>
  ) : null;
  const tags = value.map((tag) => (
    <InputGroup.Addon key={tag} style={s.tag}>
      <Chip variant="surface" label={tag} onPress={() => onRemove(tag)}>
        <Icon name="x" size={12} color="textDim" />
      </Chip>
    </InputGroup.Addon>
  ));
  return [head, tags];
}

/** A list of short names typed into one entry. Each becomes a tag when a
 * separator or Enter closes it, and the entry follows the last tag on its
 * line, inside the same shell, moving to the next line only when that one has
 * too little room left. A press on a tag takes it away and hands the caret
 * back to the entry, and a name still being typed is kept when the entry
 * loses focus. `separators` is every character that closes a name. The caret
 * stays in the entry after Enter, which a browser would otherwise answer by
 * taking the focus away. */
export function TagsInput({ label, icon, separators = ',\n', ...entry }: Readonly<TagsInputProps>) {
  const s = useStyles(sDefinition);
  const scope = useStyleScope();
  const metrics = useControlMetrics();
  const tags = useTagDraft({ ...entry, separators });
  const focus = useTagFocus({ ...entry, close: tags.close });
  const led = Boolean(icon) || entry.value.length > 0;
  const inset = sharedStyle(`tags-input:inset:${metrics.py}`, { ps: metrics.py }, scope);
  return (
    <InputGroup.Root label={label} style={led ? [s.shell, inset] : null}>
      {addonsOf({ icon, value: entry.value, onRemove: focus.remove, s })}
      <InputGroup.Input
        value={tags.draft}
        onValueChange={tags.type}
        onSubmit={focus.enter}
        onBlur={focus.leave}
        entryRef={focus.entry}
        placeholder={entry.placeholder}
        textStyle={entry.textStyle}
        minW={ENTRY_MIN}
        {...(led ? { ps: 0 } : null)}
      />
    </InputGroup.Root>
  );
}
