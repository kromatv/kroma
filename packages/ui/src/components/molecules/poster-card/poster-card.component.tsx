import { type ReactNode, useState } from 'react';
import { type StyleScope, color, sharedStyle, styles, useStyleScope } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { typeSpec as textRoles, fontSizes as textSizes } from '#ui/core/tokens';
import { Box } from '#ui/components/atoms/box';
import { Focusable, FocusRing } from '#ui/components/atoms/focusable';
import { Img } from '#ui/components/atoms/img';
import { Text } from '#ui/components/atoms/text';
import { WatchedBadge } from '#ui/components/atoms/watched-badge';
import { FADE_UNIT, tintFill } from '#ui/components/molecules/media-card';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { CardProgress } from '#ui/lib/progress/card-progress.component';
import { gradient } from '#ui/lib/style/css';

/** Where a <PosterCard> sets its words. */
type PosterCaption = 'over' | 'under' | 'fallback';

type Placement = Exclude<PosterCaption, 'fallback'> | 'none';

interface PosterCardProps {
  title: string;
  /** A word above the title naming what the tile is - `FILM`, `SERIES`. Cased by
   *  the style, so pass it in the reading case. Omit it and the title sits alone. */
  overline?: string;
  /** Portrait key art. Falls back to the `tint` fill. */
  art: string | null;
  tint: readonly [string, string];
  /** Resume / series-completion position, 0..1, or null for no bar. */
  progress?: number | null;
  watched?: boolean;
  /** Picked among its row, as a season among a show's: ringed in the accent colour. */
  selected?: boolean;
  /** Where the title and the overline sit: `over` the art's foot on a dark band
   *  (the default), or `under` it, a line of title and a quieter line of
   *  overline, leaving lettered key art such as a show's season posters clear.
   *  `fallback` sets the band only while no art carries the title (none given,
   *  or it failed to load), for a screen that already names the focused tile. */
  caption?: PosterCaption;
  /** An explicit tile width. Omit inside a <Grid>, whose cell already sets the
   *  column width; a VIRTUALISED grid has no cell to fill (its rows are laid out
   *  from the item size it was given), so there the tile states its own. */
  width?: number;
  onPress?: () => void;
  /** OK held on a remote, or a finger held on the tile. */
  onLongPress?: () => void;
  onFocus?: () => void;
  autoFocus?: boolean;
}

const frameOf = (width: number | string, scope: StyleScope) =>
  sharedStyle(`poster-card:${width}`, { width, radius: 'xl' }, scope);
/** The 2:3 portrait tile of the browse grids (Films, Series). It fills its grid cell
 *  rather than declaring a width, so the grid owns the column maths. */
function PosterCard({
  title,
  overline,
  art,
  tint,
  progress = null,
  watched = false,
  selected = false,
  caption = 'over',
  width,
  onPress,
  onLongPress,
  onFocus,
  autoFocus,
}: Readonly<PosterCardProps>) {
  const scope = useStyleScope();

  const s = useStyles(sDefinition);
  const { placement, onArtError } = useCaptionPlacement(caption, art);
  const placed = placeCaption(placement, { title, overline });

  return (
    <Focusable
      onPress={onPress}
      onLongPress={onLongPress}
      onFocus={onFocus}
      autoFocus={autoFocus}
      label={title}
      selected={selected}
      focusScale={1.05}
      style={frameOf(width ?? '100%', scope)}
    >
      <FocusRing asChild>
        <Box
          aspect={2 / 3}
          radius="xl"
          overflow="hidden"
          dataSet={FADE_UNIT}
          style={tintFill(tint, scope)}
        >
          <Img src={art} fill noCrossFade onError={onArtError} />
          {watched ? <WatchedBadge /> : null}
          {placed.over}
          <CardProgress value={progress} />
          {selected ? <Box absolute top={0} start={0} end={0} bottom={0} style={s.ring} /> : null}
        </Box>
      </FocusRing>
      {placed.under}
    </Focusable>
  );
}

interface Words {
  title: string;
  overline?: string;
}

interface Placed {
  over: ReactNode;
  under: ReactNode;
}

function useCaptionPlacement(caption: PosterCaption, art: string | null) {
  const [failed, setFailed] = useState<string | null>(null);
  return { placement: placementOf(caption, art, failed), onArtError: () => setFailed(art) };
}

function placementOf(caption: PosterCaption, art: string | null, failed: string | null): Placement {
  if (caption !== 'fallback') {
    return caption;
  }
  return art !== null && art !== failed ? 'none' : 'over';
}

function placeCaption(placement: Placement, words: Words): Placed {
  if (placement === 'none') {
    return { over: null, under: null };
  }
  if (placement === 'under') {
    return { over: null, under: <UnderArt {...words} /> };
  }
  return { over: <OverArt {...words} />, under: null };
}

function OverArt({ title, overline }: Readonly<Words>) {
  const s = useStyles(sDefinition);
  const ramp = useStyles(rampDefinition);
  const tv = useEntryDefaults().size === 'tv';
  return (
    <Box absolute start={0} end={0} bottom={0} px={14} pt={48} pb={12} gap={3} style={ramp.band}>
      {overline ? (
        <Text style={tv ? s.overlineTv : s.overline} lines={1}>
          {overline}
        </Text>
      ) : null}
      <Text style={tv ? s.titleTv : s.title} lines={2}>
        {title}
      </Text>
    </Box>
  );
}

function UnderArt({ title, overline }: Readonly<Words>) {
  const s = useStyles(sDefinition);
  const tv = useEntryDefaults().size === 'tv';
  return (
    <Box style={s.under}>
      <Text variant={tv ? 'labelTv' : 'label'} lines={1}>
        {title}
      </Text>
      {overline ? (
        <Text variant={tv ? 'metaTv' : 'meta'} color="textDim" lines={1}>
          {overline}
        </Text>
      ) : null}
    </Box>
  );
}

const BAND = `linear-gradient(to bottom, ${color('black/0')}, ${color('black/70')} 40px, ${color('black/70')})`;

const rampDefinition = styles({ band: gradient(BAND) });

const sDefinition = styles({
  ring: { borderWidth: 3, border: 'accent', radius: 'xl' },
  under: { pt: 10, px: 2, gap: 2 },
  overline: {
    font: 'ui',
    fontWeight: '700',
    fontSize: textRoles.overline.size,
    lineHeight: 14,
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    color: 'white/65',
  },
  title: {
    font: 'display',
    fontWeight: '700',
    fontSize: textSizes.largeLabel,
    lineHeight: 22,
    color: 'white',
  },
  overlineTv: { text: 'footnoteTv', color: 'white/65' },
  titleTv: { text: 'subheadingTv', fontSize: textRoles.labelTv.size, color: 'white' },
});

export type { PosterCaption, PosterCardProps };
export { PosterCard };
