import { useT } from '@kromatv/ui';
import { Box, classes, Focusable, styles, sv, Text, useStyles } from '@kromatv/ui/kit';
import {
  episodesLabel,
  isPartial,
  seasonCardTone,
} from '#web/features/catalog/detail/seasons/season-card';
import { SeasonCardBadge } from '#web/features/catalog/detail/seasons/season-card-badge.component';
import type { ViewedSeason } from '#web/features/catalog/detail/seasons/season-rows';
import { page } from '#web/shared/ui';

const sDefinition = styles({ bold: { fontWeight: '700' } });

const seasonCard = sv({
  base: {
    row: true,
    align: 'center',
    gap: 12,
    radius: 'xl',
    px: 16,
    py: 12,
    w: '100%',
    maxW: 448,
    border: 'white/8',
    bg: 'white/3',
    _hover: { border: 'accent/50', bg: 'white/6' },
  },
  variants: {
    tone: {
      normal: {},
      partial: {
        border: 'accent/30',
        bg: 'accent/6',
        _hover: { border: 'accent/60', bg: 'accent/10' },
      },
      locked: {
        border: 'white/5',
        bg: 'white/2',
        _hover: { border: 'white/5', bg: 'white/2' },
      },
    },
  },
  defaults: { tone: 'normal' },
});

function SeasonWords({ season, name }: Readonly<Pick<ViewedSeason, 'season'> & { name: string }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Box minW={0} flex>
      <Text variant="meta" lines={1} style={s.bold}>
        {name}
      </Text>
      <Text variant="meta" color={isPartial(season) ? 'accent' : 'white/45'} lines={1} mt={2}>
        {episodesLabel(t, season)}
      </Text>
    </Box>
  );
}

/** Stands in for a season with no episode to list. Pressing it asks for the
 * season; to a viewer who may not, or once it is asked for, it only reports. */
export function SeasonRequestCard({
  season,
  canRequest,
  onPick,
}: Readonly<ViewedSeason & { onPick: () => void }>) {
  const pageScoped = useStyles(page);
  const t = useT();
  const tone = seasonCardTone({ season, canRequest });
  const name = season.name ?? t('discover.seasonN', { n: String(season.number) });
  return (
    <div className={classes(pageScoped.gutter)}>
      <Focusable
        sv={seasonCard}
        vars={{ tone }}
        disabled={tone === 'locked'}
        label={name}
        onPress={onPick}
      >
        {({ hovered }) => (
          <>
            <SeasonWords season={season} name={name} />
            <SeasonCardBadge season={season} tone={tone} hovered={hovered} />
          </>
        )}
      </Focusable>
    </div>
  );
}
