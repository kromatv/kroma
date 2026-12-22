import type { DiscoverEntry, DiscoverType } from '@kromatv/client/discovery';
import { useT } from '@kromatv/ui';
import { Box, classes, Icon, Row, styles, Text, useStyles } from '@kromatv/ui/kit';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { DiscoverCard } from '#web/features/requests/discover-card.component';
import { TitlesUnread } from '#web/features/requests/titles-unread.component';
import type { TrendingState } from '#web/features/requests/use-discover-search.hook';
import { PosterRail, SkeletonRow } from '#web/shared/ui';

const CAPTION_HEIGHT = 52;

const RAILS = [
  { kind: 'movie', type: 'movie', title: 'discover.trendingMovies' },
  { kind: 'show', type: 'tv', title: 'discover.trendingShows' },
] as const;

const sDefinition = styles({
  heading: { m: 0 },
  inlineLink: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
    textDecorationLine: 'none',
    borderRadius: 'var(--radius-sm)',
  },
  fadeIn: {
    animationKeyframes: 'fade-in',
    animationDuration: '300ms',
    animationTimingFunction: 'var(--ease-out)',
  },
});

function RailHeading({ title, children }: Readonly<{ title: string; children?: ReactNode }>) {
  const s = useStyles(sDefinition);
  return (
    <Row between gap={12} mt={36} mb={16}>
      {/* Still an <h2>: <Text accessibilityRole="header"> can only render an h1. */}
      <h2 className={classes(s.heading)}>
        <Row gap={8}>
          <Icon name="flame" size={20} thickness={2} color="accent" />
          <Text variant="h2">{title}</Text>
        </Row>
      </h2>
      {children}
    </Row>
  );
}

function SeeAll({ type }: Readonly<{ type: 'movie' | 'tv' }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Link to="/trending/$type" params={{ type }} className={classes(s.inlineLink)}>
      <Text variant="meta" color="textDim">
        {t('discover.seeAll')}
      </Text>
      <Icon name="chevron-right" size={15} thickness={2.4} color="textDim" />
    </Link>
  );
}

interface TrendRailProps {
  rail: (typeof RAILS)[number];
  entries: readonly DiscoverEntry[];
}

function TrendRail({ rail, entries }: Readonly<TrendRailProps>) {
  const t = useT();
  const titles = entries.filter(({ kind }) => kind === rail.kind);
  if (titles.length === 0) {
    return null;
  }
  return (
    <section>
      <RailHeading title={t(rail.title)}>
        <SeeAll type={rail.type} />
      </RailHeading>
      <PosterRail
        data={titles}
        extraHeight={CAPTION_HEIGHT}
        renderItem={(entry) => <DiscoverCard entry={entry} />}
      />
    </section>
  );
}

interface TrendingBrowseProps {
  state: TrendingState;
  type: DiscoverType;
}

/** What is trending this week, a rail for each kind of title `type` lets through, or why
 * it cannot be read. */
export function TrendingBrowse({ state, type }: Readonly<TrendingBrowseProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  if (state.loading) {
    return (
      <Box>
        <RailHeading title={t('discover.trending')} />
        <SkeletonRow />
      </Box>
    );
  }
  if (state.error && state.entries.length === 0) {
    return <TitlesUnread error={state.error} />;
  }
  return (
    <div className={classes(s.fadeIn)}>
      {RAILS.filter((rail) => type === 'all' || type === rail.type).map((rail) => (
        <TrendRail key={rail.type} rail={rail} entries={state.entries} />
      ))}
    </div>
  );
}
