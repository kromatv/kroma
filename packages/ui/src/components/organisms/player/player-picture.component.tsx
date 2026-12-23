import type { PlayerView } from './hooks/use-player-root.hook';
import { Stage } from './parts/stage';
import { StageFlashView } from './parts/stage-flash';

/** The picture with its cues, and what a key just did to it. */
export function PlayerPicture({ player }: Readonly<{ player: PlayerView }>) {
  const { c, slots, layout, chrome, ambient, locked, input, nudges } = player;
  return (
    <>
      <Stage
        controller={c}
        stageSize={layout.stageSize}
        settingsShrink={chrome.settingsShrink}
        ambient={ambient.mode}
        appearance={slots.subtitles.appearance}
        clearance={chrome.cueClearance}
        locked={locked}
        elsewhere={slots.elsewhere}
        onPress={input.onStagePress}
        onLongPress={input.onStageLongPress}
      >
        {slots.media}
      </Stage>
      <StageFlashView flash={nudges.flash} scale={layout.metrics.scale} lift={chrome.introLift} />
    </>
  );
}
