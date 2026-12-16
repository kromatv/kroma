import type { AgeRating as AgeRatingValue } from '@kromatv/client/media';
import { AgeRating, Box, radius as cornerRadius, styles, Text, useStyles } from '@kromatv/ui/kit';
import { FACT_SEPARATOR, heroFacts } from '#mobile/lib/hero-meta';
import { type } from '#mobile/lib/theme';

export interface HeroMetaProps {
  facts: readonly (string | number | null | undefined)[];
  rating?: number | null;
  ageRating?: AgeRatingValue | null;
  badge?: string | null;
}

function RatingFact({ rating, lead }: Readonly<{ rating: number; lead: string }>) {
  const s = useStyles(sDefinition);

  return (
    <>
      {lead}
      <Text style={s.star}>★</Text>
      {` ${rating.toFixed(1)}`}
    </>
  );
}

/** A title page's meta line: its facts on one line, then its rating out of ten,
 *  its age rating and a quality badge, each left out where the title has none. */
export function HeroMeta({ facts, rating, ageRating, badge }: Readonly<HeroMetaProps>) {
  const s = useStyles(sDefinition);
  const line = heroFacts(facts);

  return (
    <Box style={s.row}>
      <Text lines={1} style={s.facts}>
        {line}
        {rating ? <RatingFact rating={rating} lead={line ? FACT_SEPARATOR : ''} /> : null}
      </Text>
      <AgeRating rating={ageRating} />
      {badge ? (
        <Box style={s.badge}>
          <Text style={s.badgeText}>{badge}</Text>
        </Box>
      ) : null}
    </Box>
  );
}

const sDefinition = styles({
  row: { row: true, align: 'center', gap: 10 },
  facts: { ...type.caption, color: 'text', fontWeight: '600', shrink: 1 },
  star: { color: 'accentText' },
  badge: { px: 8, py: 3, bg: 'surface2/85', radius: cornerRadius.badge },
  badgeText: { ...type.small, color: 'text' },
});
