import type { BottomSheetModal } from '@gorhom/bottom-sheet';
import type { MediaItem } from '@kromatv/client/media';
import { useCast } from '@kromatv/ui';
import { Box, Button, type IconName, styles, useStyles } from '@kromatv/ui/kit';
import { useRef } from 'react';
import { Alert } from 'react-native';
import { CastSheet } from '#mobile/components/cast/cast-sheet.component';
import { MoreActions, type MoreEntry } from '#mobile/components/more-actions.component';
import { MyListRound, RateRound, RoundRow } from '#mobile/components/secondary-actions.component';
import { TrailerButton } from '#mobile/components/trailer-button.component';
import { type DownloadState, useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { useModuleEntries } from '#mobile/lib/module-entries.hook';
import { radius, spacing } from '#mobile/lib/theme';

function downloadBarLabel(state: DownloadState, t: ReturnType<typeof useT>): string {
  if (state.status === 'done') {
    return t('offline.downloaded');
  }
  if (state.status === 'downloading') {
    return state.progress >= 0
      ? t('offline.downloading', { percent: Math.round(state.progress * 100) })
      : t('offline.downloading', { percent: '' }).replace('%', '').trim();
  }
  if (state.status === 'paused') {
    return state.progress >= 0
      ? `${t('offline.paused')} · ${Math.round(state.progress * 100)}%`
      : t('offline.paused');
  }
  if (state.status === 'queued') {
    return t('offline.queued');
  }
  return t('offline.download');
}

function downloadIcon(state: DownloadState): IconName {
  if (state.status === 'done') {
    return 'check';
  }
  if (state.status === 'paused') {
    return 'player-pause-filled';
  }
  return 'download';
}

function DetailActionButton({
  primary = false,
  icon,
  label,
  onPress,
  progress = 0,
}: Readonly<{
  primary?: boolean;
  icon: IconName;
  label: string;
  onPress(): void;
  progress?: number;
}>) {
  const s = useStyles(sDefinition);
  return (
    <Box style={[s.actionFrame, !primary && s.downloadFrame]}>
      {progress > 0 ? (
        <Box
          style={[s.downloadFill, { width: `${Math.min(100, Math.round(progress * 100))}%` }]}
          pointerEvents="none"
        />
      ) : null}
      <Button
        block
        variant={primary ? 'primary' : 'ghost'}
        size="md"
        focusScale={1}
        style={s.actionButton}
        icon={icon}
        label={label}
        onPress={onPress}
      />
    </Box>
  );
}

type TitleMarks = Readonly<{
  watched: boolean | undefined;
  onToggleWatched: (() => void) | undefined;
  onReport: (() => void) | undefined;
  onCast: () => void;
}>;

function moreEntries(
  { watched, onToggleWatched, onReport, onCast }: TitleMarks,
  t: ReturnType<typeof useT>,
): (MoreEntry | null)[] {
  return [
    onToggleWatched
      ? {
          key: 'watched',
          icon: watched ? 'eye-off' : 'eye',
          label: t(watched ? 'content.markUnwatched' : 'content.markWatched'),
          onSelect: onToggleWatched,
        }
      : null,
    { key: 'cast', icon: 'cast', label: t('cast.title'), onSelect: onCast },
    onReport
      ? { key: 'report', icon: 'flag', label: t('report.action'), onSelect: onReport }
      : null,
  ];
}

function DetailMore({
  title,
  item,
  ...marks
}: Readonly<TitleMarks & { title: string; item: MediaItem }>) {
  const t = useT();
  const modules = useModuleEntries(item.kind === 'episode' ? 'episode' : 'movie', item.id);
  return <MoreActions title={title} entries={[...moreEntries(marks, t), ...modules]} />;
}

export function DetailActions({
  playLabel,
  onPlay,
  watched,
  onToggleWatched,
  onReport,
  item,
}: Readonly<{
  playLabel: string;
  onPlay(): void;
  watched?: boolean;
  onToggleWatched?(): void;
  onReport?(): void;
  item: MediaItem;
}>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const downloads = useDownloads();
  const state = downloads.stateFor(item.id);
  const title = item.metadata?.title ?? item.title;
  // Always offered: a cast button that appears only when a receiver happens to be
  // awake is one nobody learns exists. With no TV the picker says so.
  const { playOn } = useCast();
  const devices = useRef<BottomSheetModal>(null);
  return (
    <Box style={s.actions}>
      <DetailActionButton primary icon="player-play-filled" label={playLabel} onPress={onPlay} />
      <DetailActionButton
        icon={downloadIcon(state)}
        label={downloadBarLabel(state, t)}
        progress={state.status === 'downloading' || state.status === 'paused' ? state.progress : 0}
        onPress={() => {
          if (state.status === 'none') {
            downloads.start(item);
          } else if (state.status === 'queued') {
            downloads.cancel(item.id);
          } else if (state.status === 'downloading') {
            Alert.alert(title, undefined, [
              { text: t('offline.pause'), onPress: () => downloads.pause(item.id) },
              {
                text: t('offline.cancelDownload'),
                style: 'destructive',
                onPress: () => downloads.cancel(item.id),
              },
              { text: t('common.back'), style: 'cancel' },
            ]);
          } else if (state.status === 'paused') {
            Alert.alert(title, undefined, [
              { text: t('offline.resume'), onPress: () => downloads.resume(item.id) },
              {
                text: t('offline.cancelDownload'),
                style: 'destructive',
                onPress: () => downloads.cancel(item.id),
              },
              { text: t('common.back'), style: 'cancel' },
            ]);
          } else if (state.status === 'done') {
            void downloads.remove(item.id);
          }
        }}
      />
      <RoundRow>
        <MyListRound id={item.id} />
        {item.kind === 'episode' ? null : <RateRound id={item.id} />}
        <TrailerButton
          shape="round"
          kind="movie"
          tmdbId={item.kind === 'movie' ? item.metadata?.tmdbId : null}
          title={title}
        />
        <DetailMore
          title={title}
          item={item}
          watched={watched}
          onToggleWatched={onToggleWatched}
          onReport={onReport}
          onCast={() => devices.current?.present()}
        />
      </RoundRow>
      {/* Picking a TV starts the title on it, from the account's own resume
          point, which the receiver already knows. */}
      <CastSheet
        ref={devices}
        offerLocal={false}
        onPick={(id) => {
          devices.current?.dismiss();
          if (id) {
            void playOn(id, item.id);
          }
        }}
      />
    </Box>
  );
}

const sDefinition = styles({
  actions: { gap: spacing.sm + spacing.xs },
  actionFrame: { radius: radius.lg, overflow: 'hidden' },
  actionButton: { radius: radius.lg },
  downloadFrame: { bg: 'surface2' },
  downloadFill: {
    absolute: true,
    top: 0,
    bottom: 0,
    start: 0,
    bg: 'accentSoft',
  },
});
