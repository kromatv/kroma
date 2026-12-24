import {
  AgeRating,
  type AgeRatingValue,
  Badge,
  Box,
  type BoxProps,
  qualityTone,
  Text,
} from '@kromatv/ui/kit';

export interface TitleFactsProps extends Pick<BoxProps, 'gap' | 'mb'> {
  rating: number | null | undefined;
  ageRating: AgeRatingValue | null | undefined;
  meta: string;
  badge: string | null;
}

/** What there is to know about a title on one line: how good, for which age,
 * its length or seasons, and how sharp. */
export function TitleFacts({ rating, ageRating, meta, badge, ...box }: Readonly<TitleFactsProps>) {
  return (
    <Box row wrap align="center" {...box}>
      {rating ? (
        <>
          <Text variant="strongTv" color="accentText">
            {`${rating.toFixed(1)}★`}
          </Text>
          <Text variant="labelTv" color="textDim">
            ·
          </Text>
        </>
      ) : null}
      <AgeRating rating={ageRating} size="tv" />
      <Text variant="labelTv" color="textMuted">
        {meta}
      </Text>
      {badge ? (
        <Badge tone={qualityTone(badge)} size="tv">
          {badge}
        </Badge>
      ) : null}
    </Box>
  );
}
