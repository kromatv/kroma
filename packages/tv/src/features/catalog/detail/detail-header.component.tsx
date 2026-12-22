import {
  AgeRating,
  type AgeRatingValue,
  Badge,
  Box,
  qualityTone,
  styles,
  Text,
  typeSpec as textRoles,
  useStyles,
} from '@kromatv/ui/kit';

export interface DetailHeaderProps {
  kind: string;
  title: string;
  rating: number | null | undefined;
  ageRating: AgeRatingValue | null | undefined;
  meta: string;
  badge: string | null;
  overview: string | null | undefined;
}

/** The words of a title page: what kind of title it is, its name, its facts on
 * one line and its synopsis. */
export function DetailHeader({ kind, title, overview, ...facts }: Readonly<DetailHeaderProps>) {
  const s = useStyles(sDefinition);
  return (
    <>
      <Text variant="overlineTv" color="accentText">
        {kind}
      </Text>
      <Text variant="hero" style={s.title}>
        {title}
      </Text>
      <DetailFacts {...facts} />
      {overview ? (
        <Text lines={3} variant="bodyTv" maxW={680} mb={26} color="text/82">
          {overview}
        </Text>
      ) : null}
    </>
  );
}

type DetailFactsProps = Pick<DetailHeaderProps, 'rating' | 'ageRating' | 'meta' | 'badge'>;

function DetailFacts({ rating, ageRating, meta, badge }: Readonly<DetailFactsProps>) {
  return (
    <Box row wrap align="center" gap={13} mb={18}>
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
      {badge ? <Badge tone={qualityTone(badge)}>{badge}</Badge> : null}
    </Box>
  );
}

const sDefinition = styles({
  title: {
    mt: 14,
    mb: 16,
    fontSize: textRoles.heroTv.size,
    lineHeight: 78,
    fontWeight: '700',
    letterSpacing: -1.64,
  },
});
