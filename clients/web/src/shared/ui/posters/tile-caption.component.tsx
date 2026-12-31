import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, Icon, lineBox, Row, Text, type } from '@kromatv/ui/kit';

const KIND_KEY: Record<'movie' | 'show', MessageKey> = {
  movie: 'discover.kindMovie',
  show: 'discover.kindShow',
};

const TOP = 8;

const BETWEEN = 2;

const DETAILS = lineBox(Number(type.meta.lineHeight), 1, 1);

/** The px a {@link TileCaption} takes under its poster. */
export const TILE_CAPTION = TOP + lineBox(Number(type.label.lineHeight), 1, 1) + BETWEEN + DETAILS;

export interface TileCaptionProps {
  title: string;
  kind: 'movie' | 'show';
  year: number | null;
  rating: number | null;
}

function Rating({ rating }: Readonly<{ rating: number }>) {
  return (
    <Row gap={3} align="center">
      <Icon name="star-filled" size={10} color="accent" />
      <Text variant="meta" color="accent">
        {rating.toFixed(1)}
      </Text>
    </Row>
  );
}

function Detail({ first, text }: Readonly<{ first: boolean; text: string }>) {
  return (
    <Row gap={6} align="center">
      {first ? null : (
        <Text variant="meta" color="white/20">
          ·
        </Text>
      )}
      <Text variant="meta" color="textDim">
        {text}
      </Text>
    </Row>
  );
}

/** What stands under a poster: the title, then one line of details. A detail the poster is too
 * narrow for is left out whole, the last one first. */
export function TileCaption({ title, kind, year, rating }: Readonly<TileCaptionProps>) {
  const t = useT();
  const details = year === null ? [t(KIND_KEY[kind])] : [String(year), t(KIND_KEY[kind])];
  return (
    <Box mt={TOP} px={2}>
      <Text variant="label" lines={1}>
        {title}
      </Text>
      <Row wrap gap={6} mt={BETWEEN} h={DETAILS} align="center" overflow="hidden">
        {rating === null ? null : <Rating rating={rating} />}
        {details.map((text, index) => (
          <Detail key={text} first={rating === null && index === 0} text={text} />
        ))}
      </Row>
    </Box>
  );
}
