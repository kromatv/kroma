import type { MediaItem } from '@kromatv/client/media';
import { useCast } from '@kromatv/ui';
import { Box, Button, type IconName, styles } from '@kromatv/ui/kit';
import { useRef } from 'react';
import { CastSheet } from '#mobile/components/cast/cast-sheet.component';
import { MoreActions, type MoreEntry } from '#mobile/components/more-actions.component';
import { PlayRow } from '#mobile/components/play-row.component';
import {
  MyListRound,
  RateRound,
  RoundRow,
  SeriesRound,
} from '#mobile/components/secondary-actions.component';
import { TrailerButton } from '#mobile/components/trailer-button.component';
import { type DownloadAction, useDownloadAction } from '#mobile/components/download-action.hook';
import { useDownloadOnceWhole } from '#mobile/components/download-once-whole.hook';
import { useT } from '#mobile/lib/i18n';
import { useModuleEntries } from '#mobile/lib/module-entries.hook';
import { useSharePage } from '#mobile/lib/share-page.hook';
import { radius, spacing } from '#mobile/lib/theme';
import type { SheetHandle } from '#mobile/components/ui';

function DetailActionButton({
  primary = false,
  icon,
  label,
  onPress,
  progress = null,
}: Readonly<{
  primary?: boolean;
  icon: IconName;
  label: string;
  onPress(): void;
  progress?: number | null;
}>) {
  return (
    <Box style={[s.actionFrame, !primary && s.downloadFrame]}>
      {progress !== null && progress > 0 ? (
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
  { watched, onToggleWatched, onReport, onCast, onShare }: TitleMarks & { onShare: () => void },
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
    { key: 'share', icon: 'share', label: t('common.share'), onSelect: onShare },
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
  const share = useSharePage();
  const own = moreEntries({ ...marks, onShare: () => share(`/movies/${item.id}`) }, t);
  return <MoreActions title={title} entries={[...own, ...modules]} />;
}

function DownloadFace({ offered, icon, label, progress, onPress }: DownloadAction) {
  return offered ? (
    <DetailActionButton icon={icon} label={label} progress={progress} onPress={onPress} />
  ) : null;
}

function DownloadButton({ item }: Readonly<{ item: MediaItem }>) {
  return <DownloadFace {...useDownloadAction(item)} />;
}

function AwaitedDownloadButton({ item }: Readonly<{ item: MediaItem }>) {
  return <DownloadFace {...useDownloadOnceWhole(item)} />;
}

type TitleDownloadProps = Readonly<{ item: MediaItem; isAwaited?: boolean }>;

function TitleDownload({ item, isAwaited }: TitleDownloadProps) {
  return isAwaited ? <AwaitedDownloadButton item={item} /> : <DownloadButton item={item} />;
}

export function DetailActions({
  playLabel,
  onPlay,
  watched,
  onToggleWatched,
  onReport,
  item,
  listed,
  isAwaited,
}: Readonly<{
  playLabel: string;
  onPlay(): void;
  watched?: boolean;
  onToggleWatched?(): void;
  onReport?(): void;
  item: MediaItem;
  listed?: MediaItem;
  isAwaited?: boolean;
}>) {
  const title = item.metadata?.title ?? item.title;
  // Always offered: a cast button that shows only when a receiver is awake is one nobody learns
  // of.
  const { playOn } = useCast();
  const devices = useRef<SheetHandle>(null);
  return (
    <Box style={s.actions}>
      <PlayRow item={listed} title={title}>
        <DetailActionButton primary icon="player-play-filled" label={playLabel} onPress={onPlay} />
      </PlayRow>
      <TitleDownload item={item} isAwaited={isAwaited} />
      <RoundRow>
        <MyListRound id={item.id} />
        <SeriesRound showId={item.showId} />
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

const s = styles({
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
