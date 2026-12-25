import {
  activeTheme,
  Box,
  color,
  type ColorValue,
  Row,
  sharedStyle,
  styles,
  type StyleScope,
  Text,
  type TypeRole,
  useStyleScope,
  useThemeVersion,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

const PAD: Partial<Record<TypeRole, { px: number; py: number }>> = {
  overline: { px: 8, py: 3 },
};

const DEFAULT_PAD = { px: 11, py: 5 };

interface PillProps {
  ink: ColorValue;
  bg: ColorValue;
  variant?: TypeRole;
  leading?: ReactNode;
  children: ReactNode;
}

export function Pill({ ink, bg, variant = 'meta', leading, children }: Readonly<PillProps>) {
  const pad = PAD[variant] ?? DEFAULT_PAD;
  return (
    <Row self="flex-start" shrink={0} gap={6} radius="pill" bg={bg} px={pad.px} py={pad.py}>
      {leading}
      <Text variant={variant} color={ink}>
        {children}
      </Text>
    </Row>
  );
}

const s = styles({
  dot: { radius: 'circle', flexGrow: 0, flexShrink: 0, flexBasis: 'auto' },
  breathe: {
    animationKeyframes: 'kroma-breathe',
    animationDuration: '2s',
    animationTimingFunction: 'ease-in-out',
    animationIterationCount: 'infinite',
  },
});

const dotOf = (size: number, tone: ColorValue, scope: StyleScope) =>
  sharedStyle(
    `pill:dot:${size}:${tone}`,
    {
      width: size,
      height: size,
      backgroundColor: color(tone, activeTheme(scope.theme)),
    },
    scope,
  );

interface PillDotProps {
  tone: ColorValue;
  size?: number;
  pulse?: boolean;
}

/** The dot a status pill leads with. */
export function PillDot({ tone, size = 6, pulse }: Readonly<PillDotProps>) {
  const scope = useStyleScope();
  useThemeVersion();

  return <Box style={[s.dot, dotOf(size, tone, scope), pulse ? s.breathe : null]} />;
}
