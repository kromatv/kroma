import type { LedgerEpisode } from '@kromatv/client/requests';
import { datedDayLabel, episodeTag, resolveImageUrl, sizedImageUrl } from '@kromatv/core';
import { ModuleSlot, useAdminHost } from '@kromatv/module-sdk';
import { useLocale, useT } from '@kromatv/ui';
import { Badge, Box, Icon, Img, Row, styles, Table, useStyles } from '@kromatv/ui/kit';
import { FollowToggle } from '#admin/features/monitoring/monitoring-follow-toggle.component';
import {
  type EpisodeState,
  episodeState,
  fileLabel,
} from '#admin/features/monitoring/monitoring-model';
import {
  type HeadedColumn,
  HeadedTable,
  TextCell,
} from '#admin/shared/console/headed-table.component';

const STATE_TONES = {
  available: 'success',
  grabbed: 'info',
  missing: 'warning',
  untracked: 'neutral',
  upcoming: 'neutral',
} as const satisfies Record<EpisodeState, string>;

const STILL_H = 54;

const COLUMNS: readonly HeadedColumn[] = [
  { labelKey: 'monitoring.colFollowed', width: 60 },
  { labelKey: null, width: 96, from: 'md' },
  { labelKey: 'monitoring.colEpisode', width: 76 },
  { labelKey: 'monitoring.colName', flex: 1, min: 180 },
  { labelKey: 'monitoring.colAired', width: 112, from: 'md' },
  { labelKey: 'monitoring.colFile', width: 124, from: 'md' },
  { labelKey: 'monitoring.colState', width: 104, align: 'end' },
  { labelKey: null, width: 88 },
];

const sDefinition = styles({
  tag: { fontVariant: ['tabular-nums'] },
  unnamed: { fontStyle: 'italic' },
});

interface EpisodeProps {
  tmdbId: number;
  title: string;
  today: string;
  followed: boolean;
  onToggle: (episode: LedgerEpisode, monitored: boolean) => void;
}

interface TableProps extends EpisodeProps {
  episodes: readonly LedgerEpisode[];
  isSaving: (unit: { season: number; episode: number }) => boolean;
}

interface RowProps extends EpisodeProps {
  episode: LedgerEpisode;
  saving: boolean;
}

export function EpisodeTable({ episodes, isSaving, ...row }: Readonly<TableProps>) {
  return (
    <HeadedTable variant="plain" labelKey="monitoring.episodes" columns={COLUMNS}>
      {episodes.map((episode) => (
        <EpisodeRow
          key={`${episode.season}-${episode.episode}`}
          {...row}
          episode={episode}
          saving={isSaving(episode)}
        />
      ))}
    </HeadedTable>
  );
}

function FollowCell({ episode, title, followed, saving, onToggle }: Readonly<RowProps>) {
  const t = useT();
  const locked = episode.heldByRequest;
  const blocked = locked ? t('monitoring.heldByRequest') : undefined;
  return (
    <Table.Cell>
      <FollowToggle
        state={episode.wantedId === null ? 'off' : 'on'}
        name={`${episodeTag(episode)} · ${title}`}
        busy={saving}
        disabled={!followed || locked}
        reason={followed ? blocked : t('monitoring.seasonsLocked')}
        onToggle={(next) => onToggle(episode, next)}
      />
    </Table.Cell>
  );
}

function StillCell({ episode }: Readonly<{ episode: LedgerEpisode }>) {
  const { apiBase } = useAdminHost();
  return (
    <Table.Cell>
      <Box h={STILL_H} radius="xs" overflow="hidden" bg="tint/6" center>
        {episode.stillUrl ? (
          <Img
            src={resolveImageUrl(apiBase, sizedImageUrl(episode.stillUrl, 192))}
            fit="cover"
            fill
          />
        ) : (
          <Icon name="photo" size={18} color="textMuted" />
        )}
      </Box>
    </Table.Cell>
  );
}

function NameCell({ episode }: Readonly<{ episode: LedgerEpisode }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  if (!episode.name) {
    return (
      <TextCell color="textMuted" lines={1} style={s.unnamed}>
        {t('monitoring.episodeUnnamed')}
      </TextCell>
    );
  }
  return (
    <TextCell color={episode.wantedId === null ? 'textMuted' : 'text'} lines={1}>
      {episode.name}
    </TextCell>
  );
}

function TagCell({ episode }: Readonly<{ episode: LedgerEpisode }>) {
  const s = useStyles(sDefinition);
  return (
    <TextCell font="mono" color="textDim" style={s.tag}>
      {episodeTag(episode)}
    </TextCell>
  );
}

function AiredCell({ episode }: Readonly<{ episode: LedgerEpisode }>) {
  const t = useT();
  const locale = useLocale();
  return (
    <TextCell color="textDim" lines={1}>
      {episode.airDate
        ? datedDayLabel(episode.airDate, locale)
        : t('monitoring.episodeDateUnknown')}
    </TextCell>
  );
}

function StateCell({ episode, today }: Readonly<Pick<RowProps, 'episode' | 'today'>>) {
  const t = useT();
  const state = episodeState(episode, today);
  return (
    <Table.Cell>
      <Row gap={6} align="center">
        {episode.heldByRequest ? <Icon name="lock" size={13} color="textMuted" /> : null}
        <Badge tone={STATE_TONES[state]}>{t(`monitoring.st.${state}`)}</Badge>
      </Row>
    </Table.Cell>
  );
}

function EpisodeRow(props: Readonly<RowProps>) {
  const { episode, tmdbId, title } = props;
  return (
    <Table.Row>
      <FollowCell {...props} />
      <StillCell episode={episode} />
      <TagCell episode={episode} />
      <NameCell episode={episode} />
      <AiredCell episode={episode} />
      <TextCell color="textMuted" lines={1}>
        {fileLabel(episode.video) ?? ''}
      </TextCell>
      <StateCell episode={episode} today={props.today} />
      <Table.Cell>
        <Box align="flex-end">
          <ModuleSlot
            name="monitoring.search"
            kind="show"
            tmdbId={tmdbId}
            title={title}
            season={episode.season}
            episode={episode.episode}
            compact
          />
        </Box>
      </Table.Cell>
    </Table.Row>
  );
}
