import type { RefObject } from 'react';
import { type StyleProp, TextInput, type TextInputProps, type TextStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { activeTheme, color, sharedStyle, styles, useStyleScope, useTheme } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { Caret } from '#ui/lib/field/caret.component';
import { useContentHeight } from '#ui/lib/field/content-height.hook';
import { CONTROL, NO_OUTLINE, PLACEHOLDER, useEntryFontSize } from '#ui/lib/field/field-shell';

// The row `rows` counts: the md shell's content line, so an area of one line is
// exactly a <TextField> tall.
const LINE = CONTROL.md.line;

interface Rows {
  rows?: number;
  maxRows?: number;
}

const boundsOf = ({ rows = 3, maxRows = 10 }: Rows) => ({
  lines: maxRows,
  min: rows * LINE,
  max: maxRows * LINE,
});

function useInk(size: number, { min, max }: Readonly<ReturnType<typeof boundsOf>>) {
  const scope = useStyleScope();
  const fontSize = useEntryFontSize(size);
  return sharedStyle(
    `text-area:entry:${min}:${max}:${fontSize}`,
    { color: 'text', minHeight: min, maxHeight: max, fontSize },
    scope,
  );
}

interface TypedAreaProps extends TextInputProps, Rows {
  input: RefObject<TextInput | null>;
  fontSize: number;
  autoSize?: boolean;
  textStyle: StyleProp<TextStyle>;
}

/** The entry of a shell with a real keyboard. It grows with what is written,
 *  unless `autoSize` is off. */
export function TypedArea(props: Readonly<TypedAreaProps>) {
  const { input, fontSize, rows, maxRows, autoSize = true, textStyle, ...told } = props;
  const s = useStyles(sDefinition);
  const scope = useStyleScope();
  const theme = useTheme();
  const bounds = boundsOf({ rows, maxRows });
  const ink = useInk(fontSize, bounds);
  const grown = useContentHeight(bounds.min, bounds.max);
  const fixed = sharedStyle(`text-area:height:${bounds.min}`, { height: bounds.min }, scope);
  return (
    <TextInput
      ref={input}
      multiline
      {...told}
      placeholderTextColor={color(PLACEHOLDER, activeTheme(scope.theme))}
      autoCorrect={false}
      autoCapitalize="sentences"
      selectionColor={theme.colors.accent}
      onContentSizeChange={autoSize ? grown.onContentSizeChange : undefined}
      style={[s.entry, NO_OUTLINE, ink, textStyle, autoSize ? grown.style : fixed]}
    />
  );
}

interface SoftAreaProps extends Rows {
  value: string;
  placeholder?: string;
  textStyle: StyleProp<TextStyle>;
}

/** What is written, on a television: a display, so nothing can summon the
 *  platform's own keyboard. */
export function SoftArea({ value, placeholder = '', textStyle, ...rows }: Readonly<SoftAreaProps>) {
  const s = useStyles(sDefinition);
  const { lines, min } = boundsOf(rows);
  return (
    <Box row align="flex-end" gap={2} flex minH={min}>
      <Text lines={lines} style={[s.shown, textStyle]} color={value ? 'text' : PLACEHOLDER}>
        {value || placeholder}
      </Text>
      <Caret height={LINE} />
    </Box>
  );
}

const sDefinition = styles({
  entry: {
    flex: true,
    w: '100%',
    minW: 0,
    borderWidth: 0,
    bg: 'transparent',
    p: 0,
    // The kit's line, so `rows` is the same height whatever leading a font has.
    lineHeight: LINE,
    // Android centres the text of a tall entry by default.
    textAlignVertical: 'top',
  },
  shown: { shrink: 1 },
});
