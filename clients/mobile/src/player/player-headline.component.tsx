import type { MediaItem } from '@kromatv/client/media';
import { qualityBadge, titleRuntime } from '@kromatv/core';
import { Box, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { spacing, type } from '#mobile/lib/theme';
import { episodeLine, headline } from './title-lines';

function Rating({ rating }: Readonly<{ rating: number }>) {
  const s = useStyles(definition);
  return (
    <Box style={s.rating}>
      <Icon name="star-filled" size={12} color="accentText" />
      <Text style={s.ratingText}>{rating.toFixed(1)}</Text>
    </Box>
  );
}

/** What plays, under the picture of an upright phone: its name, its place in a
 * series, then its year, length, quality and note. */
export function PlayerHeadline({ item }: Readonly<{ item: MediaItem }>) {
  const s = useStyles(definition);
  const t = useT();
  const facts = [item.year, titleRuntime(t, item), qualityBadge(item)].filter(Boolean).join(' · ');
  const rating = item.metadata?.rating;
  return (
    <Box style={s.heading}>
      <Text style={s.title}>{headline(item)}</Text>
      {item.showTitle ? <Text style={s.episode}>{episodeLine(item)}</Text> : null}
      <Box style={s.facts}>
        {facts ? <Text style={s.fact}>{facts}</Text> : null}
        {rating ? <Rating rating={rating} /> : null}
      </Box>
    </Box>
  );
}

const definition = styles({
  heading: { gap: spacing.sm },
  title: { ...type.title },
  episode: { ...type.caption, color: 'text' },
  facts: { row: true, wrap: true, align: 'center', gap: spacing.sm + spacing.xs },
  fact: { ...type.caption },
  rating: { row: true, align: 'center', gap: spacing.xs },
  ratingText: { ...type.caption, color: 'accentText', fontWeight: '600' },
});
