import type { LedgerEpisode, RequestId } from '@kromatv/client/requests';
import { datedDayLabel, qualityBadgeForVideo } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { ModuleSlot, TABULAR, useLocale, useT } from '@kromatv/module-sdk';
import { Box, Img, Row, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { episodeNumber, type EpisodeState } from './request-ledger-state';

const STATE_FACE = {
  onDisk: { label: 'requests.stateOnDisk', tone: 'success' },
  queued: { label: 'requests.stateQueued', tone: 'info' },
  unaired: { label: 'requests.stateUnaired', tone: 'textDim' },
  missing: { label: 'requests.stateMissing', tone: 'accentText' },
  untracked: { label: 'requests.stateUntracked', tone: 'textDim' },
} as const satisfies Record<EpisodeState, { label: MessageKey; tone: string }>;

function EpisodeName({ episode }: Readonly<{ episode: LedgerEpisode }>) {
  const t = useT();
  return (
    <Row gap={7} align="baseline" minW={0}>
      <Text variant="meta" color="accentText" shrink={0} style={TABULAR}>
        {episodeNumber(episode)}
      </Text>
      <Text variant="label" lines={1} shrink={1} minW={0}>
        {episode.name ?? t('requests.episodeUnnamed')}
      </Text>
    </Row>
  );
}

function Separator() {
  return (
    <Text variant="meta" color="text/25">
      ·
    </Text>
  );
}

function EpisodeFacts({
  episode,
  state,
}: Readonly<{ episode: LedgerEpisode; state: EpisodeState }>) {
  const t = useT();
  const locale = useLocale();
  const { label, tone } = STATE_FACE[state];
  const quality = qualityBadgeForVideo(episode.video);
  return (
    <Row gap={6} align="center" wrap>
      <Box w={6} h={6} shrink={0} radius="circle" bg={tone} />
      <Text variant="meta" color={tone}>
        {t(label)}
      </Text>
      <Separator />
      <Text variant="meta" color="textDim" style={TABULAR}>
        {episode.airDate ? datedDayLabel(episode.airDate, locale) : '-'}
      </Text>
      {quality ? (
        <>
          <Separator />
          <Text variant="meta" color="hdr">
            {quality}
          </Text>
        </>
      ) : null}
    </Row>
  );
}

interface LedgerEpisodeRowProps {
  requestId: RequestId;
  episode: LedgerEpisode;
  state: EpisodeState;
  leading: ReactNode;
  trailing: ReactNode;
}

/** One episode of a requested title: its still, its name and where it stands,
 *  between what the ledger puts before it and after it. */
export function LedgerEpisodeRow(props: Readonly<LedgerEpisodeRowProps>) {
  const { requestId, episode, state, leading, trailing } = props;
  return (
    <Row gap={12} align="center" px={12} py={10}>
      {leading}
      <Box w={78} h={44} shrink={0} radius="sm" overflow="hidden" bg="surface2">
        <Img src={episode.stillUrl} fit="cover" fill />
      </Box>
      <Box flex minW={0} gap={3}>
        <EpisodeName episode={episode} />
        <EpisodeFacts episode={episode} state={state} />
        <ModuleSlot
          name="requests.episode.progress"
          requestId={requestId}
          season={episode.season}
          episode={episode.episode}
        />
      </Box>
      <Row gap={6} shrink={0}>
        {trailing}
      </Row>
    </Row>
  );
}
