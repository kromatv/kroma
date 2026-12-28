import { Box, ListRow } from '@kromatv/ui/kit';
import { SheetTitle } from '#mobile/components/ui';
import type { useT } from '#mobile/lib/i18n';
import { MenuRow, SwitchRow } from '#mobile/player/track-sheet-rows.component';

export type SheetView =
  | 'menu'
  | 'quality'
  | 'audio'
  | 'audioFilter'
  | 'subtitles'
  | 'appearance'
  | 'speed';

export function SheetMenu(
  at: Readonly<{
    t: ReturnType<typeof useT>;
    quality: string;
    audioCount: number;
    audio: string | undefined;
    filter: string | null;
    subtitles: string;
    appearance: string;
    speed: string | null;
    statsOn: boolean;
    onToggleStats(): void;
    go(view: SheetView): void;
    onReport(): void;
  }>,
) {
  return (
    <Box>
      <SheetTitle>{at.t('player.settings')}</SheetTitle>
      <ListRow.Group>
        <MenuRow
          icon="badge-4k"
          label={at.t('player.quality')}
          value={at.quality}
          onPress={() => at.go('quality')}
        />
        {at.audioCount > 1 ? (
          <MenuRow
            icon="wave-sine"
            label={at.t('player.audioTracks')}
            value={at.audio}
            onPress={() => at.go('audio')}
          />
        ) : null}
        {at.filter === null ? null : (
          <MenuRow
            icon="adjustments-horizontal"
            label={at.t('player.audioFilters')}
            value={at.filter}
            onPress={() => at.go('audioFilter')}
          />
        )}
        <MenuRow
          icon="badge-cc"
          label={at.t('player.subtitles')}
          value={at.subtitles}
          onPress={() => at.go('subtitles')}
        />
        <MenuRow
          icon="typography"
          label={at.t('player.subAppearance')}
          value={at.appearance}
          onPress={() => at.go('appearance')}
        />
        {at.speed === null ? null : (
          <MenuRow
            icon="gauge"
            label={at.t('player.speed')}
            value={at.speed}
            onPress={() => at.go('speed')}
          />
        )}
        <SwitchRow
          icon="chart-bar"
          label={at.t('player.stats')}
          checked={at.statsOn}
          onPress={at.onToggleStats}
        />
        <MenuRow icon="flag" label={at.t('report.action')} onPress={at.onReport} />
      </ListRow.Group>
    </Box>
  );
}
