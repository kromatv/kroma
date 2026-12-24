import { Pressable } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Progress } from '#ui/components/atoms/progress';
import { Text } from '#ui/components/atoms/text';
import {
  SUB_COLORS,
  SUB_SIZES,
  type SubSize,
} from '#ui/components/organisms/player/lib/subtitle-appearance';
import { type StyleScope, sharedStyle, styles, useStyleScope, useStyles, useTheme } from '#ui/core';
import { a11yState } from '#ui/lib/a11y/a11y';
import { VIRTUAL_FOCUS } from '#ui/lib/player/virtual-focus';
import { panel } from './panel-style';
import { usePanelText } from './panel-text.hook';

interface PickProps<V> {
  value: V;
  onPick: (value: V) => void;
}

const SIZE_LABEL: Record<SubSize, string> = { sm: 'S', md: 'M', lg: 'L', xl: 'XL' };

export function Choice({ label }: Readonly<{ label: string }>) {
  const s = useStyles(panel);
  const text = usePanelText();

  return (
    <Box row align="center" center px={14} style={s.pill} accessibilityRole="text">
      <Text style={text.note} color="text/92">
        {label}
      </Text>
    </Box>
  );
}

export function Sizes({ value, onPick }: Readonly<PickProps<SubSize>>) {
  return (
    <Box row gap={8}>
      {SUB_SIZES.map((size) => (
        <SizeCell key={size} value={size} on={size === value} onPick={onPick} />
      ))}
    </Box>
  );
}

function SizeCell({ value, on, onPick }: Readonly<PickProps<SubSize> & { on: boolean }>) {
  const pill = useStyles(panel);
  const s = useStyles(definition);
  const text = usePanelText();
  const label = SIZE_LABEL[value];

  return (
    <Pressable
      {...VIRTUAL_FOCUS}
      onPress={() => onPick(value)}
      accessibilityRole="button"
      accessibilityLabel={label}
      {...a11yState({ selected: on })}
      style={[pill.pill, s.size, on ? s.sizeOn : null]}
    >
      <Text style={text.note} color={on ? 'accentInk' : 'text/70'}>
        {label}
      </Text>
    </Pressable>
  );
}

const ringOf = (shadow: string, scope: StyleScope) =>
  sharedStyle(`swatch:ring:${shadow}`, { boxShadow: shadow }, scope);

export function Swatches({ value, onPick }: Readonly<PickProps<string>>) {
  return (
    <Box row gap={14}>
      {SUB_COLORS.map((color) => (
        <Swatch key={color} value={color} on={color === value} onPick={onPick} />
      ))}
    </Box>
  );
}

interface SwatchProps {
  value: (typeof SUB_COLORS)[number];
  on: boolean;
  onPick: (value: string) => void;
}

function Swatch({ value, on, onPick }: Readonly<SwatchProps>) {
  const { colors } = useTheme();
  const scope = useStyleScope();
  const ring = on ? `0 0 0 2px ${colors.accent}` : '0 0 0 1px rgba(255, 255, 255, 0.2)';

  return (
    <Pressable
      {...VIRTUAL_FOCUS}
      onPress={() => onPick(value)}
      accessibilityRole="button"
      accessibilityLabel={value}
      {...a11yState({ selected: on })}
    >
      <Box w={32} h={32} radius="pill" bg={value} style={ringOf(ring, scope)} />
    </Pressable>
  );
}

export function Meter({ value }: Readonly<{ value: number }>) {
  const s = useStyles(definition);
  const text = usePanelText();

  return (
    <Box row align="center" gap={14}>
      <Box flex>
        <Progress value={value / 100} trackColor="white/14" rounded />
      </Box>
      <Text style={[text.section, s.percent]}>{`${value}%`}</Text>
    </Box>
  );
}

const definition = styles({
  percent: { minW: 52, textAlign: 'end', fontVariant: ['tabular-nums'] },
  size: { flex: 1, align: 'center' },
  sizeOn: { bg: 'accent' },
});
