import type { StyleProp, ViewStyle } from 'react-native';
import {
  type ColorValue,
  type StyleScope,
  sharedStyle,
  styles,
  sv,
  useStyleScope,
  useSv,
} from '#ui/core';
import { growth, fontSizes as textSizes, typeSpec as textRoles } from '#ui/core/tokens';
// A labelled artwork tile for anything that groups titles. `background` is the
// instant fill under the art, `wash` the veil over it that keeps the label
// readable; both are CSS gradient strings.

import type { ReactNode } from 'react';
import { Box } from '#ui/components/atoms/box';
import { Focusable, type FocusableProps } from '#ui/components/atoms/focusable';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Img } from '#ui/components/atoms/img';
import { Text } from '#ui/components/atoms/text';

import { gradient } from '#ui/lib/style/css';

const NO_POINTER: ViewStyle = styles({ none: { pointerEvents: 'none' } }).none;

const WIDESCREEN = 16 / 9;

// Matched to the label it sits beside rather than to a token: the two read as
// one line, so the glyph grows with the type and not with the theme.
const GLYPH: Record<CategoryTileSize, number> = { md: 18, tv: 29 };
const INSET: Record<CategoryTileSize, number> = { md: 16, tv: 20 };

const categoryTileVariants = sv({
  slots: {
    frame: { shrink: 0, radius: 'xl' },
    label: { font: 'display', fontWeight: '700', color: 'white' },
    meta: {
      font: 'ui',
      fontWeight: '600',
      color: 'white/72',
      fontVariant: ['tabular-nums'],
    },
  },
  variants: {
    size: {
      md: {
        label: { fontSize: textSizes.largeLabel, lineHeight: 22 },
        meta: { fontSize: textSizes.caption },
      },
      tv: {
        label: { fontSize: textRoles.bodyTv.size, lineHeight: 36 },
        meta: { fontSize: textRoles.metaTv.size },
      },
    },
  },
  defaults: { size: 'tv' },
});

type CategoryTileSize = 'md' | 'tv';

interface CategoryTileProps extends Omit<FocusableProps, 'children' | 'style' | 'label'> {
  label: string;
  meta?: string;
  art?: string | null;
  background?: string;
  wash?: string;
  accent?: ColorValue;
  /** Drawn before the label, at the label's own size. Absent where the glyph
   *  subset this build ships has none for it (see lib/genre-icon). */
  icon?: IconName;
  size?: CategoryTileSize;
  /** An explicit tile width. Omit inside a <Grid>, whose cell already sets the
   *  column width. */
  width?: number;
  aspect?: number;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}

const washOf = (wash: string, scope: StyleScope) =>
  sharedStyle(`category:wash:${wash}`, gradient(wash), scope);

const widthOf = (width: number | string, scope: StyleScope) =>
  sharedStyle(`category:width:${width}`, { width }, scope);

type Captioned = Pick<CategoryTileProps, 'label' | 'meta' | 'accent' | 'icon' | 'children'> & {
  size: CategoryTileSize;
};

function Title({ label, icon, size }: Readonly<Pick<Captioned, 'label' | 'icon' | 'size'>>) {
  const s = useSv(categoryTileVariants)({ size });
  return (
    <Box row align="center" gap={8}>
      {icon ? <Icon name={icon} size={GLYPH[size]} color="white" /> : null}
      <Text style={s.label} shrink={1} maxFontSizeMultiplier={growth.standard}>
        {label}
      </Text>
    </Box>
  );
}

function Caption({ meta, accent, size, children, ...title }: Readonly<Captioned>) {
  const s = useSv(categoryTileVariants)({ size });
  return (
    <Box absolute start={INSET[size]} end={INSET[size]} bottom={16} gap={2}>
      {accent ? <Box h={4} w={28} radius="pill" bg={accent} mb={8} /> : null}
      <Title {...title} size={size} />
      {meta ? (
        <Text style={s.meta} maxFontSizeMultiplier={growth.standard}>
          {meta}
        </Text>
      ) : null}
      {children}
    </Box>
  );
}

function CategoryTile({
  label,
  meta,
  art = null,
  background,
  wash,
  accent,
  icon,
  size = 'tv',
  width,
  aspect = WIDESCREEN,
  children,
  style,
  focusScale = 1.04,
  ...focusProps
}: Readonly<CategoryTileProps>) {
  const scope = useStyleScope();
  const s = useSv(categoryTileVariants)({ size });
  return (
    <Focusable
      {...focusProps}
      label={label}
      focusScale={focusScale}
      // Frame and artwork are the same box, on the same radius: the ring keeps
      // itself clear of the art (RING_GAP), so padding here would be a second
      // gap and a corner nobody could keep concentric.
      style={[s.frame, widthOf(width ?? '100%', scope), style]}
    >
      <Box aspect={aspect} radius="xl" overflow="hidden" bg="surface1">
        <Img src={art} background={background} position="50% 25%" fill />
        {wash ? <Box fill style={[NO_POINTER, washOf(wash, scope)]} /> : null}
        <Caption label={label} meta={meta} accent={accent} icon={icon} size={size}>
          {children}
        </Caption>
      </Box>
    </Focusable>
  );
}

export type { CategoryTileProps, CategoryTileSize };
export { CategoryTile, categoryTileVariants };
