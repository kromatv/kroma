import {
  type Chapter,
  type PlayerOnScreenProps,
  saysOnScreen,
  type StoryboardTile,
} from '@kromatv/ui';
import type { Ref } from 'react';
import { CastPanel } from '#mobile/components/cast/cast-panel.component';
import { useT } from '#mobile/lib/i18n';
import { pipSubtitle } from './native-subtitle';
import { HEADER_BUTTON } from './player-buttons';
import { PlayerDetails } from './player-details.component';
import { PlayerVideo } from './player-video.component';
import { PortraitHeader } from './portrait-header.component';
import { PortraitPlaybackStrip } from './portrait-playback-strip.component';
import { RoomActions } from './room/room-chrome.component';
import { useResumedAt } from './room/use-room-engine.hook';
import { SceneLine } from './scene-line.component';
import { SceneSheet } from './scene-sheet.component';
import { audioOptions, subtitleLabel } from './track-options';
import { TrackSheet } from './track-sheet.component';
import type { Playback, PlayedSource } from './use-playback.hook';
import type { PlayerExits } from './use-player-exits.hook';
import type { PlayerPanels } from './use-player-panels.hook';
import type { PlayerPresentation } from './use-player-presentation.hook';
import type { RelatedTitles } from './use-related-titles.hook';
import { useSubtitleNotice } from './use-subtitle-notice.hook';
import type { PlayerVideoHandle } from './video-surface.component';

/** What the parts of a player that plays draw from. */
export interface Stage {
  source: PlayedSource;
  playback: Playback;
  presentation: PlayerPresentation;
  related: RelatedTitles;
  exits: PlayerExits;
  panels: PlayerPanels;
  casting: boolean;
  onScreen: PlayerOnScreenProps;
  chapters: Chapter[];
  tileFor: (absSec: number) => StoryboardTile | null;
}

type StagePart = Readonly<{ stage: Stage }>;

const personPage = ({ name }: { name: string }) => `/person/${encodeURIComponent(name)}` as const;

const sceneLine = ({ onScreen, playback: { engine }, panels }: Stage) => (
  <SceneLine data={onScreen.data} cur={engine.cur} onPress={panels.openScene} />
);

export function StageHeader({ stage: { exits, panels, casting } }: StagePart) {
  return (
    <PortraitHeader
      onBack={exits.exit}
      casting={casting}
      onCast={panels.openCast}
      onSettings={() => panels.openSheet()}
    >
      <RoomActions look={HEADER_BUTTON} />
    </PortraitHeader>
  );
}

export function StageTransport({ stage, onPip }: StagePart & Readonly<{ onPip(): void }>) {
  const { fold, toggle } = stage.presentation;
  return (
    <PortraitPlaybackStrip
      engine={stage.playback.engine}
      chapters={stage.chapters}
      tileFor={stage.tileFor}
      onPip={onPip}
      onFullscreen={toggle}
      folded={fold !== null}
    />
  );
}

export function StageDetails({ stage }: StagePart) {
  const { source, playback, related, exits, panels } = stage;
  const { engine, subs } = playback;
  const t = useT();
  const audio = audioOptions(engine, source.item, t).find(
    ({ index }) => index === engine.audioIndex,
  );
  return (
    <PlayerDetails
      item={source.item}
      scene={sceneLine(stage)}
      audio={audio?.brief ?? t('player.noAudioTracks')}
      subtitle={subtitleLabel(subs, t)}
      rate={engine.rate}
      next={related.next}
      similar={related.similar}
      onOpenSheet={panels.openSheet}
      onPlay={({ id }) => exits.goOn.playItem(id)}
      online={!source.localUri}
      onLeave={exits.leaveFor}
    />
  );
}

const subtitleAt = (subs: Playback['subs'], sec: number) => ({
  cue: subs.cueAt(sec),
  pictures: subs.pictures,
});

const pictureOf = ({ statsOn, toggleStats, fill, setFill }: PlayerPanels) => ({
  statsOn,
  onToggleStats: toggleStats,
  fill,
  onZoom: setFill,
});

export function StageVideo({ stage, ref }: StagePart & Readonly<{ ref: Ref<PlayerVideoHandle> }>) {
  const { source, presentation, exits, panels } = stage;
  const { engine, subs, subtitle } = stage.playback;
  const { item, localUri } = source;
  return (
    <PlayerVideo
      ref={ref}
      engine={engine}
      item={item}
      {...subtitleAt(subs, engine.cur)}
      scene={sceneLine(stage)}
      appearance={panels.appearance}
      {...pictureOf(panels)}
      notice={useSubtitleNotice(subs)}
      resumedAt={useResumedAt(source.startSec)}
      onBack={presentation.fullscreen ? presentation.collapse : exits.exit}
      onOpenSheet={panels.openSheet}
      onCast={panels.openCast}
      nativeSubtitle={pipSubtitle({ subtitles: item.subtitles, localUri }, subs.active, subtitle)}
      fullscreen={presentation.fullscreen}
      folded={presentation.fold !== null}
      onFullscreen={presentation.toggle}
      tileFor={stage.tileFor}
      next={stage.related.next ?? null}
      onPlayNext={exits.goOn.playNext}
    />
  );
}

function StageScenes({ stage }: StagePart) {
  const { data, onPerson } = stage.onScreen;
  const { playback, panels, exits } = stage;
  return saysOnScreen(data) ? (
    <SceneSheet
      visible={panels.sceneOpen}
      data={data}
      cur={playback.engine.cur}
      tileFor={stage.tileFor}
      onSeek={(sec) => playback.engine.seekTo(sec)}
      onPerson={onPerson && ((person) => exits.leaveFor(personPage(person)))}
      onClose={panels.closeScene}
    />
  ) : null;
}

export function StagePanels({ stage }: StagePart) {
  const { source, playback, exits, panels, casting } = stage;
  const { engine, subs } = playback;
  return (
    <>
      <CastPanel
        visible={panels.castOpen}
        onClose={panels.closeCast}
        item={source.item}
        positionMs={() => Math.round(engine.cur * 1000)}
        airPlay={casting}
        onHanded={exits.exit}
      />
      <StageScenes stage={stage} />
      <TrackSheet
        visible={panels.sheet !== null}
        initialView={panels.sheet ?? 'menu'}
        onClose={panels.closeSheet}
        engine={engine}
        subs={subs}
        item={source.item}
        appearance={panels.appearance}
        onAppearance={panels.setAppearance}
        statsOn={panels.statsOn}
        onToggleStats={panels.toggleStats}
      />
    </>
  );
}
