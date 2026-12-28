import type { ReactNode } from 'react';
import { genreColors, genreScrim } from '@kromatv/core';
import { Box } from '#ui/components/atoms/box';
import { Focusable } from '#ui/components/atoms/focusable';
import { Icon, type IconName } from '#ui/components/atoms/icon';
import { Img } from '#ui/components/atoms/img';
import { Text } from '#ui/components/atoms/text';
import { tintGradient } from '#ui/components/molecules/media-card';
import { type StyleScope, sharedStyle, sv, useStyleScope } from '#ui/core';
import { fontSizes, growth, typeSpec } from '#ui/core/tokens';
import { genreIcon } from '#ui/lib/icons/genre-icon';
import { useLineGradient } from '#ui/lib/language/direction';
import { gradient } from '#ui/lib/style/css';
import { useTDefault } from '#ui/services/i18n';

export type GenreTileSize = 'sm' | 'tv';

const GLYPH: Record<GenreTileSize, number> = { sm: 15, tv: 24 };
const CHECK: Record<GenreTileSize, number> = { sm: 13, tv: 22 };

const tile = sv({
  slots: {
    root: { grow: 1, radius: 'lg' },
    frame: { grow: 1, justify: 'center', overflow: 'hidden', radius: 'lg', bg: 'surface3' },
    words: { gap: 3 },
    name: { font: 'ui', fontWeight: '700', color: 'white' },
    line: { row: true, align: 'center', gap: 6 },
    count: { font: 'ui', fontWeight: '500', color: 'white/86', tabular: true },
    ring: { fill: true, radius: 'lg', borderWidth: 2, border: 'accent', pointerEvents: 'none' },
    mark: { absolute: true, center: true, radius: 'circle', bg: 'accent' },
    scrim: { fill: true, pointerEvents: 'none' },
  },
  variants: {
    size: {
      sm: {
        frame: { minH: 64 },
        words: { ps: 12, pe: 30, py: 8 },
        name: { fontSize: typeSpec.label.size, lineHeight: 19 },
        count: { fontSize: fontSizes.captionRaised, lineHeight: 16 },
        mark: { w: 20, h: 20, top: 8, end: 8 },
      },
      tv: {
        frame: { minH: 116 },
        words: { ps: 24, pe: 60, py: 16 },
        name: { fontSize: typeSpec.bodyTv.size, lineHeight: 36 },
        count: { fontSize: typeSpec.metaTv.size, lineHeight: 32 },
        mark: { w: 36, h: 36, top: 14, end: 14 },
      },
    },
    plain: {
      true: { name: { color: 'text' }, count: { color: 'textMuted' } },
    },
  },
  defaults: { size: 'sm' },
});

const scrimOf = (css: string, scope: StyleScope) =>
  sharedStyle(`genre:scrim:${css}`, gradient(css), scope);

interface PressedTile {
  size: GenreTileSize;
  count: number;
  /** Left out where a press opens the genre instead of keeping it. */
  picked?: boolean;
  onPress: () => void;
}

interface FaceProps extends PressedTile {
  label: string;
  icon: IconName | undefined;
  picture?: ReactNode;
}

function Face({ size, count, picked, onPress, label, icon, picture }: Readonly<FaceProps>) {
  const plain = picture === undefined;
  const s = tile({ size, plain });
  return (
    <Focusable
      label={label}
      pressed={picked}
      autoFocus={picked}
      onPress={onPress}
      focusScale={1.03}
      style={s.root}
    >
      <Box style={s.frame}>
        {picture}
        <Box style={s.words}>
          <Text style={s.name} lines={2} maxFontSizeMultiplier={growth.standard}>
            {label}
          </Text>
          <Titles size={size} count={count} icon={icon} plain={plain} />
        </Box>
        {picked ? <Mark size={size} /> : null}
      </Box>
    </Focusable>
  );
}

interface TitlesProps extends Pick<FaceProps, 'size' | 'count' | 'icon'> {
  plain: boolean;
}

function Titles({ size, count, icon, plain }: Readonly<TitlesProps>) {
  const t = useTDefault();
  const s = tile({ size, plain });
  return (
    <Box style={s.line}>
      {icon ? (
        <Icon name={icon} size={GLYPH[size]} color={plain ? 'textMuted' : 'white/86'} />
      ) : null}
      <Text style={s.count} lines={1} maxFontSizeMultiplier={growth.standard}>
        {t('person.titleCount', { count })}
      </Text>
    </Box>
  );
}

function Mark({ size }: Readonly<{ size: GenreTileSize }>) {
  const s = tile({ size });
  return (
    <>
      <Box style={s.ring} />
      <Box style={s.mark}>
        <Icon name="check" size={CHECK[size]} thickness={3} color="accentInk" />
      </Box>
    </>
  );
}

/** Every genre at once: no picture, in the page's own colours. */
export function AllTile(pressed: Readonly<PressedTile>) {
  const t = useTDefault();
  return <Face {...pressed} label={t('browse.allGenres')} icon="layout-grid" />;
}

interface GenreTileProps extends PressedTile {
  slug: string;
  label: string;
  art: string | null | undefined;
}

/** One genre: its name over a picture washed in its own colour. */
export function GenreTile({ slug, art, ...pressed }: Readonly<GenreTileProps>) {
  const scope = useStyleScope();
  const scrim = useLineGradient(genreScrim(slug));
  const picture = (
    <>
      <Img src={art ?? null} background={tintGradient(genreColors(slug))} position="50% 25%" fill />
      <Box style={[tile().scrim, scrimOf(scrim, scope)]} />
    </>
  );
  return <Face {...pressed} icon={genreIcon(slug)} picture={picture} />;
}
