import type { MediaItem } from '@kromatv/client/media';
import { useCast } from '@kromatv/ui';
import { Box, Button, type IconName, styles, useStyles } from '@kromatv/ui/kit';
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
import { useDownloadAction } from '#mobile/components/download-action.hook';
import { useT } from '#mobile/lib/i18n';
import { useModuleEntries } from '#mobile/lib/module-entries.hook';
import { radius, spacing } from '#mobile/lib/theme';
import type { SheetHandle } from '#mobile/components/ui';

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

function DownloadButton({ item }: Readonly<{ item: MediaItem }>) {
  const download = useDownloadAction(item);
  if (!download.offered) {
    return null;
  }
  return (
    <DetailActionButton
      icon={download.icon}
      label={download.label}
      progress={download.progress}
      onPress={download.onPress}
    />
  );
}

export function DetailActions({
  playLabel,
  onPlay,
  watched,
  onToggleWatched,
  onReport,
  item,
  listed,
}: Readonly<{
  playLabel: string;
  onPlay(): void;
  watched?: boolean;
  onToggleWatched?(): void;
  onReport?(): void;
  item: MediaItem;
  listed?: MediaItem | undefined;
}>) {
  const s = useStyles(sDefinition);

  const title = item.metadata?.title ?? item.title;
  // Always offered: a cast button that appears only when a receiver happens to be
  // awake is one nobody learns exists. With no TV the picker says so.
  const { playOn } = useCast();
  const devices = useRef<SheetHandle>(null);
  return (
    <Box style={s.actions}>
      <PlayRow item={listed} title={title}>
        <DetailActionButton primary icon="player-play-filled" label={playLabel} onPress={onPlay} />
      </PlayRow>
      <DownloadButton item={item} />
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
