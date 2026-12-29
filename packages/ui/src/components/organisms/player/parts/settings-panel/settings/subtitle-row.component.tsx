import { Box } from '#ui/components/atoms/box';
import { subtitleName } from '#ui/components/organisms/player/lib/subtitle-name';
import type { PlayerSub } from '#ui/components/organisms/player/types';
import { style } from '#ui/core';
import { useT } from '#ui/services/i18n';
import { AiBadge } from './ai-badge.component';
import { SelectRow } from './select-row.component';
import { TrashButton } from './trash-button.component';

const MIN_W = style({ minWidth: 0 });

interface SubtitleRowProps {
  track: PlayerSub;
  selected: boolean;
  onPick: (index: number) => void;
  /** Absent for an account that may not delete a generated track. */
  onDelete?: (subId: string) => void;
}

/** One subtitle track. A picture sub cannot be rendered as text, so its row is
 *  inert and reads as such rather than being hidden (the track does exist). */
export function SubtitleRow({ track, selected, onPick, onDelete }: Readonly<SubtitleRowProps>) {
  const generated = track.ai ? track.subId : null;

  if (!generated || !onDelete) {
    return (
      <Box>
        <Box style={MIN_W} opacity={opacityOf(track)}>
          <TrackChoice track={track} selected={selected} onPick={onPick} />
        </Box>
      </Box>
    );
  }
  return (
    <Box row align="center" gap={8}>
      <Box flex={1} style={MIN_W} opacity={opacityOf(track)}>
        <TrackChoice track={track} selected={selected} onPick={onPick} />
      </Box>
      <TrashButton label="player.subGenDelete" onPress={() => onDelete(generated)} />
    </Box>
  );
}

const FORMATS: Readonly<Record<string, string>> = { dvd_subtitle: 'DVD', hdmv_pgs_subtitle: 'PGS' };

const opacityOf = ({ selectable }: PlayerSub) => (selectable ? 1 : 0.4);

function TrackChoice({ track, selected, onPick }: Readonly<Omit<SubtitleRowProps, 'onDelete'>>) {
  const t = useT();
  const codec = FORMATS[track.codec] ?? track.codec.toUpperCase();

  return (
    <SelectRow
      label={subtitleName(t, track)}
      sub={track.selectable ? codec : `${codec} · ${t('player.pictureSub')}`}
      trailing={track.ai ? <AiBadge /> : null}
      selected={selected}
      onActivate={() => {
        if (track.selectable) {
          onPick(track.index);
        }
      }}
    />
  );
}
