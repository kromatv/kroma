import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { ChosenFrame, Focusable, type FocusableProps } from '#ui/components/atoms/focusable';
import { Grid } from '#ui/components/atoms/grid';
import { Icon } from '#ui/components/atoms/icon';
import { Text } from '#ui/components/atoms/text';
import { sv, useBreakpoint } from '#ui/core';
import { fontSizes, growth, typeSpec } from '#ui/core/tokens';
import { nameOf } from '#ui/lib/a11y/name-of';
import type { ControlSize } from '#ui/lib/field/field-shell';

const CELL: Record<ControlSize, { min: number; gap: number; width: number }> = {
  sm: { min: 100, gap: 6, width: 520 },
  md: { min: 88, gap: 6, width: 316 },
  tv: { min: 168, gap: 20, width: 1040 },
};

const CHECK: Record<ControlSize, number> = { sm: 13, md: 13, tv: 22 };

const COMPACT = {
  root: { gap: 8, px: 5, pt: 12, pb: 10 },
  mark: { w: 22, h: 22, end: -6, bottom: -6 },
  label: { fontSize: fontSizes.captionRaised, lineHeight: 17 },
  hint: { fontSize: fontSizes.captionRaised, lineHeight: 16 },
} as const;

const tile = sv({
  slots: {
    root: { grow: 1, align: 'center', radius: 'lg', ':hover': { bg: 'tint/6' } },
    mark: {
      absolute: true,
      center: true,
      radius: 'circle',
      bg: 'accent',
      border: 'surface2',
      borderWidth: 2,
    },
    label: { fontWeight: '600', textAlign: 'center' },
    hint: { color: 'textDim', textAlign: 'center' },
  },
  variants: {
    size: {
      sm: COMPACT,
      md: COMPACT,
      tv: {
        root: { gap: 14, px: 10, pt: 22, pb: 18 },
        mark: { w: 38, h: 38, end: -10, bottom: -10 },
        label: { fontSize: typeSpec.labelTv.size, lineHeight: 34 },
        hint: { fontSize: typeSpec.metaTv.size, lineHeight: 32 },
      },
    },
    disabled: { true: { root: { opacity: 0.5 } } },
  },
  defaults: { size: 'sm', disabled: false },
});

interface ChoiceTileProps extends Pick<FocusableProps, 'role' | 'disabled' | 'onPress'> {
  size: ControlSize;
  on: boolean;
  media: ReactNode;
  children: ReactNode;
}

export function ChoiceTile(props: Readonly<ChoiceTileProps>) {
  const { size, on, media, disabled = false, children, ...control } = props;
  return (
    <Focusable
      {...control}
      disabled={disabled}
      checked={on}
      label={nameOf(children)}
      focusScale={1.03}
      sv={tile}
      vars={{ size, disabled }}
    >
      <Box>
        {media}
        {on ? <Mark size={size} /> : null}
      </Box>
      {children}
      {on ? <ChosenFrame radius="lg" /> : null}
    </Focusable>
  );
}

function Mark({ size }: Readonly<{ size: ControlSize }>) {
  return (
    <Box style={tile({ size }).mark}>
      <Icon name="check" size={CHECK[size]} thickness={3} color="accentInk" />
    </Box>
  );
}

interface TileTextProps {
  part: 'Label' | 'Hint';
  size: ControlSize;
  children: ReactNode;
}

const WORDS = { Label: 'label', Hint: 'hint' } as const;

const isOneWord = (words: ReactNode) => typeof words === 'string' && !/\s/.test(words);

export function TileText({ part, size, children }: Readonly<TileTextProps>) {
  return (
    <Text
      lines={isOneWord(children) ? 1 : 2}
      maxFontSizeMultiplier={growth.standard}
      style={tile({ size })[WORDS[part]]}
    >
      {children}
    </Text>
  );
}

export function TileGrid({ size, children }: Readonly<{ size: ControlSize; children: ReactNode }>) {
  const phone = useBreakpoint() === 'base';
  return <Grid {...CELL[phone && size === 'sm' ? 'md' : size]}>{children}</Grid>;
}
