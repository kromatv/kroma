import type { RefObject } from 'react';
import { type StyleProp, TextInput, type TextInputProps, type TextStyle } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import {
  activeTheme,
  color,
  type StyleScope,
  sharedStyle,
  styles,
  useStyleScope,
  useTheme,
} from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { Caret } from '#ui/lib/field/caret.component';
import {
  type ControlMetrics,
  NO_OUTLINE,
  PLACEHOLDER,
  useEntryFontSize,
} from '#ui/lib/field/field-shell';

const typeOf = ({ fontSize, line }: ControlMetrics, scope: StyleScope) =>
  sharedStyle(`text-field:type:${fontSize}:${line}`, { fontSize, lineHeight: line }, scope);

const inputOf = (fontSize: number, minHeight: number, scope: StyleScope) =>
  sharedStyle(
    `text-field:input:${fontSize}:${minHeight}`,
    { color: 'text', minHeight, fontSize },
    scope,
  );

interface TypedEntryProps extends TextInputProps {
  input: RefObject<TextInput | null>;
  metrics: ControlMetrics;
  textStyle: StyleProp<TextStyle>;
}

/** The entry of a shell with a real keyboard. */
export function TypedEntry({ input, metrics, textStyle, ...told }: Readonly<TypedEntryProps>) {
  const scope = useStyleScope();
  const s = useStyles(sDefinition);
  const theme = useTheme();
  const fontSize = useEntryFontSize(metrics.fontSize);
  return (
    <TextInput
      ref={input}
      {...told}
      placeholderTextColor={color(PLACEHOLDER, activeTheme(scope.theme))}
      autoCorrect={false}
      autoCapitalize="none"
      spellCheck={false}
      selectionColor={theme.colors.accent}
      style={[s.input, NO_OUTLINE, inputOf(fontSize, metrics.line, scope), textStyle]}
    />
  );
}

interface SoftValueProps {
  value: string;
  masked: boolean;
  placeholder?: string;
  metrics: ControlMetrics;
  textStyle: StyleProp<TextStyle>;
}

/** The value and its caret where the on-screen keyboard writes: no entry, so
 *  nothing can summon the platform's own keyboard. */
export function SoftValue({
  value,
  masked,
  placeholder = '',
  metrics,
  textStyle,
}: Readonly<SoftValueProps>) {
  const scope = useStyleScope();
  const s = useStyles(sDefinition);
  const shown = masked ? '•'.repeat(value.length) : value;
  return (
    <Box row align="center" flex gap={2} h={metrics.line}>
      {/* Native clips a line taller than its box, so the line is the box's. */}
      <Text
        lines={1}
        style={[s.tvValue, typeOf(metrics, scope), textStyle]}
        color={value ? 'text' : PLACEHOLDER}
      >
        {shown || placeholder}
      </Text>
      <Caret height={metrics.line} />
    </Box>
  );
}

const sDefinition = styles({
  input: { flex: true, minW: 0, borderWidth: 0, bg: 'transparent', p: 0 },
  tvValue: { shrink: 1 },
});
