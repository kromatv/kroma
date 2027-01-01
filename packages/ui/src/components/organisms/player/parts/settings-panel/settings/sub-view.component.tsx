import type { ReactNode, Ref } from 'react';
import type { PanelHandle } from '#ui/components/organisms/player/lib/nav';
import type { PanelSettings } from '../settings-panel-props';
import { AmbientPanel } from './ambient-panel.component';
import { AudioFilterPanel } from './audio-filter-panel.component';
import { AudioPanel } from './audio-panel.component';
import { ChaptersPanel } from './chapters-panel.component';
import type { SubViewId } from './entries';
import { OnScreenPanel } from './on-screen-panel.component';
import { QualityPanel } from './quality-panel.component';
import { ReportPanel } from './report-panel.component';
import { SpeedPanel } from './speed-panel.component';
import { SubtitleAppearancePanel } from './subtitle-appearance-panel.component';
import { SubtitlesPanel } from './subtitles-panel.component';

interface SubViewProps extends PanelSettings {
  view: SubViewId;
  onBack: () => void;
  /** Taken by a panel that steps back inside itself before the menu. */
  ref?: Ref<PanelHandle>;
}

const NO_TILE = () => null;

const PANELS: Record<SubViewId, (props: Readonly<SubViewProps>) => ReactNode> = {
  onScreen: ({ onScreen, controller, tileAt = NO_TILE, onPerson, onClose, ref }) =>
    onScreen ? (
      <OnScreenPanel
        ref={ref}
        data={onScreen}
        cur={controller.cur}
        tileAt={tileAt}
        onPerson={onPerson}
        onSeek={(sec) => {
          controller.seekTo(sec);
          onClose();
        }}
      />
    ) : null,
  chapters: ({ controller, chapters = [], tileAt = NO_TILE, onClose }) => (
    <ChaptersPanel
      chapters={chapters}
      cur={controller.cur}
      tileAt={tileAt}
      onSelect={(chapter) => {
        controller.seekTo(chapter.startMs / 1000);
        onClose();
      }}
    />
  ),
  quality: ({ controller, onBack }) => (
    <QualityPanel
      qualities={controller.qualities}
      current={controller.qualityId}
      onSelect={(id) => controller.setQuality(id)}
      onBack={onBack}
    />
  ),
  engine: ({ controller, onBack }) =>
    controller.engines ? (
      <QualityPanel
        qualities={controller.engines}
        current={controller.engineId ?? ''}
        onSelect={(id) => controller.setEngine?.(id)}
        onBack={onBack}
      />
    ) : null,
  audio: ({ controller, onBack }) => (
    <AudioPanel
      tracks={controller.audioTracks}
      current={controller.audioIndex}
      onSelect={(index) => controller.setAudio(index)}
      onBack={onBack}
    />
  ),
  audioFilter: ({ controller, onBack }) => (
    <AudioFilterPanel
      current={controller.audioFilter}
      onSelect={(mode) => controller.setAudioFilter(mode)}
      onBack={onBack}
    />
  ),
  subtitles: ({ controller, subtitleGen, onBack, ref }) => (
    <SubtitlesPanel
      ref={ref}
      subs={controller.subtitles}
      current={controller.subtitleIndex}
      onSelect={(index) => controller.setSubtitle(index)}
      gen={subtitleGen}
      onBack={onBack}
    />
  ),
  appearance: ({ appearance, onAppearanceChange }) => (
    <SubtitleAppearancePanel appearance={appearance} onAppearanceChange={onAppearanceChange} />
  ),
  ambient: ({ ambient, onBack }) =>
    ambient ? (
      <AmbientPanel current={ambient.mode} onSelect={ambient.choose} onBack={onBack} />
    ) : null,
  speed: ({ controller, onBack }) => (
    <SpeedPanel
      current={controller.rate}
      onSelect={(rate) => controller.setRate(rate)}
      onBack={onBack}
    />
  ),
  report: ({ onReport }) => (onReport ? <ReportPanel onReport={onReport} /> : null),
};

/** The one panel a menu row opens. */
export function SubView(props: Readonly<SubViewProps>) {
  return PANELS[props.view](props);
}
