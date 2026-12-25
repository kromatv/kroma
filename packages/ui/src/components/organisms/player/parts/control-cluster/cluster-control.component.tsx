import { IconButton } from '#ui/components/atoms/icon-button';
import { CONTROL_SIZE, scaler } from '#ui/components/organisms/player/lib/metrics';
import type { ControlId } from '#ui/components/organisms/player/lib/nav';
import { IconPause, IconPlay } from '#ui/components/organisms/player/parts/icons.component';
import { VolumeGlyph } from '#ui/components/organisms/player/parts/volume-glyph.component';
import { styles } from '#ui/core';
import { NO_OUTLINE } from '#ui/lib/field/field-shell';
import { useT } from '#ui/services/i18n';
import { Circle, CircleControl } from './circle-control.component';
import type { ControlClusterProps } from './control-cluster.component';
import { VolumeControl } from './volume-control.component';

const s = styles({ play: { ':focus': { bg: 'accentHover' } } });

/** One control of the row. Play and volume have a shape of their own, every
 * other one is a plain circle. */
export function ClusterControl({ id, ...row }: Readonly<ControlClusterProps & { id: ControlId }>) {
  if (id === 'play') {
    return <PlayControl {...row} />;
  }
  if (id === 'volume') {
    return row.metrics.rail ? <VolumePill {...row} /> : <MuteKey {...row} />;
  }
  return (
    <CircleControl
      id={id}
      scale={row.metrics.scale}
      pipActive={row.pipActive}
      fullscreen={row.fullscreen}
      onActivate={row.onActivate}
      onFocus={row.onFocus}
      onBlur={row.onBlur}
    />
  );
}

function PlayControl(row: Readonly<ControlClusterProps>) {
  const { playing, metrics, onActivate, onFocus, onBlur } = row;
  const t = useT();
  const px = scaler(metrics.scale);
  return (
    <IconButton
      variant="primary"
      diameter={px(CONTROL_SIZE.play)}
      autoFocus
      style={[NO_OUTLINE, s.play]}
      label={playing ? t('player.pause') : t('player.play')}
      onPress={() => onActivate('play')}
      onFocus={() => onFocus('play')}
      onBlur={() => onBlur('play')}
    >
      {playing ? (
        <IconPause size={px(33)} color="accentInk" />
      ) : (
        <IconPlay size={px(35)} color="accentInk" />
      )}
    </IconButton>
  );
}

function VolumePill(row: Readonly<ControlClusterProps>) {
  const { muted, volume, volumeMax = 1, metrics, onActivate, onFocus, onBlur } = row;
  const t = useT();
  return (
    <VolumeControl
      muted={muted}
      volume={volume}
      max={volumeMax}
      px={scaler(metrics.scale)}
      onFocus={() => onFocus('volume')}
      onBlur={() => onBlur('volume')}
      onToggle={() => onActivate('volume')}
      onVolume={row.onVolume}
      onNudge={row.onVolumeNudge}
      label={t('player.volume')}
      muteLabel={t('player.mute')}
    />
  );
}

// What the pill collapses to on a row too narrow for its rail: the level is
// still set from the keyboard and the remote.
function MuteKey(row: Readonly<ControlClusterProps>) {
  const { muted, volume, metrics, onActivate, onFocus, onBlur } = row;
  const t = useT();
  const px = scaler(metrics.scale);
  return (
    <Circle
      id="volume"
      diameter={px(CONTROL_SIZE.volume)}
      label={t('player.mute')}
      onActivate={onActivate}
      onFocus={onFocus}
      onBlur={onBlur}
    >
      <VolumeGlyph level={muted ? 0 : volume} size={px(24)} />
    </Circle>
  );
}
