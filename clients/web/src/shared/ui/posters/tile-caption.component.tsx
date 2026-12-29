import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, Icon, lineBox, Row, Text, type } from '@kromatv/ui/kit';

const KIND_KEY: Record<'movie' | 'show', MessageKey> = {
  movie: 'discover.kindMovie',
  show: 'discover.kindShow',
};

const TOP = 8;

const BETWEEN = 2;

/** The px a {@link TileCaption} takes under its poster. */
export const TILE_CAPTION =
  TOP +
  lineBox(Number(type.label.lineHeight), 1, 1) +
  BETWEEN +
  lineBox(Number(type.meta.lineHeight), 1, 1);

export interface TileCaptionProps {
  title: string;
  kind: 'movie' | 'show';
  year: number | null;
  rating: number | null;
}

export function TileCaption({ title, kind, year, rating }: Readonly<TileCaptionProps>) {
  const t = useT();
  return (
    <Box mt={TOP} px={2}>
      <Text variant="label" lines={1}>
        {title}
      </Text>
      <Row gap={6} mt={BETWEEN} align="center">
        {rating === null ? null : (
          <>
            <Row gap={3} align="center">
              <Icon name="star-filled" size={10} color="accent" />
              <Text variant="meta" color="accent">
                {rating.toFixed(1)}
              </Text>
            </Row>
            <Text variant="meta" color="white/20">
              ·
            </Text>
          </>
        )}
        <Text variant="meta" color="textDim">
          {t(KIND_KEY[kind])}
        </Text>
        {year === null ? null : (
          <>
            <Text variant="meta" color="white/20">
              ·
            </Text>
            <Text variant="meta" color="textDim">
              {year}
            </Text>
          </>
        )}
      </Row>
    </Box>
  );
}
