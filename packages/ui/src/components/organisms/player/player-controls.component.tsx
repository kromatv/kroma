import { Box } from '#ui/components/atoms/box';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { useEntryDefaults } from '#ui/lib/field/field-shell';
import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import type { PlayerView } from './hooks/use-player-root.hook';
import { BAR_BUTTON, CONTROL_SIZE } from './lib/metrics';
import { CircleControl } from './parts/control-cluster/circle-control.component';
import { SkipIntroButton } from './parts/skip-intro-button';
import { TopBar } from './parts/top-bar';
import { Transport } from './parts/transport';

interface PlayerControlsProps {
  player: PlayerView;
}

const BAR_SCALE = BAR_BUTTON / CONTROL_SIZE.settings;

function BarSettings({ player: { c, nav } }: Readonly<PlayerControlsProps>) {
  return (
    <CircleControl
      id="settings"
      scale={BAR_SCALE}
      pipActive={c.pipActive}
      fullscreen={c.fullscreen}
      onActivate={nav.activate}
      onFocus={nav.focus}
      onBlur={nav.blur}
    />
  );
}

function barActions(player: PlayerView) {
  const { actions } = player.slots;
  if (!player.layout.metrics.settingsInBar) {
    return actions;
  }
  return (
    <>
      {actions}
      <BarSettings player={player} />
    </>
  );
}

function TopEdge({ player }: Readonly<PlayerControlsProps>) {
  const s = useStyles(sDefinition);
  const { slots, layout, nav, chrome, close } = player;
  return (
    <Box
      absolute
      start={0}
      end={0}
      top={0}
      z={20}
      opacity={chrome.shown ? 1 : 0}
      style={chrome.shown ? s.live : s.inert}
    >
      <TopBar
        title={slots.title}
        subtitle={slots.subtitle}
        warn={slots.warning}
        actions={barActions(player)}
        scale={layout.metrics.scale}
        onBackFocus={() => nav.focus('back')}
        onBackBlur={() => nav.blur('back')}
        onBack={() => close('close')}
      />
    </Box>
  );
}

function SkipPill({ player }: Readonly<PlayerControlsProps>) {
  const { intro, nav, ending, layout, chrome } = player;
  if (!intro) {
    return null;
  }
  return (
    <SkipIntroButton
      visible={intro.active && !nav.overlay && !ending.credits.show}
      scale={layout.metrics.scale}
      lift={chrome.introLift}
      onSkip={intro.onSkip}
      onFocus={() => nav.focus('skip')}
      onBlur={() => nav.blur('skip')}
    />
  );
}

function BottomEdge({ player }: Readonly<PlayerControlsProps>) {
  const { c, slots, chapterTrack, layout, nav, nudges, chrome } = player;
  const openChapters = () => nav.openOverlay('chapters');
  return (
    <Transport
      controller={c}
      chapters={chapterTrack.chapters}
      onChapters={chapterTrack.listed.length > 0 ? openChapters : undefined}
      tileAt={slots.transport.tileAt}
      metrics={layout.metrics}
      nav={nav}
      onSeekNudge={(dir) => nudges.seek(dir, 'hold')}
      onVolumeNudge={nudges.stepVolume}
      chromeShown={chrome.shown}
      bottomInset={chrome.bottomInset}
      onLayout={layout.onTransportLayout}
    />
  );
}

/** Whether a card over the picture has the remote, and the controls wait behind it. */
function useWaiting({ notice, ending }: PlayerView): boolean {
  const tv = useEntryDefaults().size === 'tv';
  return tv && (notice.shown || ending.credits.show);
}

/** The column the remote walks: the top bar, the skip pill, the seek bar and the row
 *  of controls. */
export function PlayerControls({ player }: Readonly<PlayerControlsProps>) {
  const s = useStyles(sDefinition);
  const waiting = useWaiting(player);
  return (
    <Box style={[s.layer, waiting && s.waiting]}>
      <FocusColumn style={s.column} onKey={player.nav.chromeKey}>
        <TopEdge player={player} />
        <SkipPill player={player} />
        <BottomEdge player={player} />
      </FocusColumn>
    </Box>
  );
}

const sDefinition = styles({
  layer: { fill: true, z: 20, pointerEvents: 'box-none' },
  column: { fill: true, pointerEvents: 'box-none' },
  waiting: { opacity: 0.4 },
  inert: { pointerEvents: 'none' },
  live: { pointerEvents: 'box-none' },
});
