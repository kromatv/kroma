import { useT } from '@kromatv/ui';
import { AgeRating, Badge, Box, Text } from '@kromatv/ui/kit';
import { heldTitle } from '#web/features/catalog/detail/held-title';
import { factLine } from '#web/features/catalog/detail/hero/hero-lines';
import { audioFlagLabel } from '#web/features/catalog/detail/media-labels';
import { qualityBadges } from '#web/shared/lib/catalog/quality-badges';
import type { TitleView } from '#web/shared/lib/catalog/title-view';

function Rating({ rating }: Readonly<{ rating: number }>) {
  return (
    <>
      <Text variant="label" color="accent" onArt>
        {`${rating.toFixed(1)}★`}
      </Text>
      <Text variant="meta" color="white/56" onArt>
        ·
      </Text>
    </>
  );
}

/** The line of facts under the title: its rating, who it is for, when and how
 * long, how good the picture is, and a warning about its sound. */
export function HeroFacts({ view }: Readonly<{ view: TitleView }>) {
  const t = useT();
  const audioFlag = audioFlagLabel(t, heldTitle(view)?.playable);
  return (
    <Box row wrap align="center" gap={10} mb={18}>
      {view.rating ? <Rating rating={view.rating} /> : null}
      <AgeRating rating={view.ageRating} />
      <Text variant="meta" color="white/72" onArt>
        {factLine(t, view)}
      </Text>
      {qualityBadges(view.video).map((badge) => (
        <Badge key={badge} tone={badge}>
          {badge}
        </Badge>
      ))}
      {audioFlag ? <Badge tone="warning">{audioFlag}</Badge> : null}
    </Box>
  );
}
