import { relativeAirDate, sentenceCase } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Badge, Divider, Row, Text } from '@kromatv/ui/kit';
import { discoverLink } from '#web/features/requests/discover-link';
import { EpisodeList } from '#web/features/requests/missing/episode-list.component';
import {
  GroupButtons,
  GroupCheckbox,
} from '#web/features/requests/missing/group-controls.component';
import { episodesOf, type MissingGroup } from '#web/features/requests/missing/missing-model';
import type { MissingActions } from '#web/features/requests/missing/use-missing-actions.hook';
import { RequestCard } from '#web/shared/ui/requests/request-card.component';

function releasedOf(group: MissingGroup, locale: string): string {
  if (group.kind === 'show') {
    return '';
  }
  return sentenceCase(relativeAirDate(group.items[0]?.airDate ?? null, locale), locale);
}

function GroupMeta({ group, gap }: Readonly<{ group: MissingGroup; gap: string }>) {
  const locale = useLocale();
  return (
    <Row gap={8} align="center" wrap mt={4}>
      <Text variant="meta" color="textDim">
        {[group.year, releasedOf(group, locale)].filter(Boolean).join(' · ')}
      </Text>
      <Badge tone="warning">{gap}</Badge>
    </Row>
  );
}

interface MissingGroupCardProps {
  group: MissingGroup;
  actions: MissingActions;
}

/** One title of the missing list, over the episodes it lacks. */
export function MissingGroupCard({ group, actions }: Readonly<MissingGroupCardProps>) {
  const t = useT();
  const episodes = episodesOf(group);
  const gap =
    group.kind === 'movie'
      ? t('requests.missingMovie')
      : t('requests.missingCount', { count: episodes.length });
  return (
    <RequestCard
      label={`${group.title} · ${gap}`}
      tmdbId={group.tmdbId}
      posterUrl={group.posterUrl}
      title={group.title}
      meta={<GroupMeta group={group} gap={gap} />}
      leading={<GroupCheckbox group={group} actions={actions} />}
      aside={<GroupButtons group={group} actions={actions} />}
      link={discoverLink(group)}
    >
      {episodes.length > 0 ? <Divider color="tint/6" /> : null}
      <EpisodeList episodes={episodes} group={group} actions={actions} />
    </RequestCard>
  );
}
