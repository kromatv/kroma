// WHICH sub-panel a view opens.
//
// One switch, so the panel's own render stays the shell it is: the eight
// `view === 'x' ? <XPanel …/> : null` lines it replaces read as eight
// independent decisions when they are one.
//
// A panel that steps back inside itself before the menu takes the ref (see
// PanelHandle); `onBack` returns to the menu.

import type { Ref } from 'react';
import type { AmbientLight } from '#ui/components/organisms/player/lib/ambient-light';
import type { PanelHandle } from '#ui/components/organisms/player/lib/nav';
import type { SubtitleAppearance } from '#ui/components/organisms/player/lib/subtitle-appearance';
import type { Chapter, PlayerController } from '#ui/components/organisms/player/types';
import type { StoryboardTile } from '#ui/services/storyboard.hook';
import type { PlayerReportCategory } from '../../../media-types';
import { AmbientPanel } from './ambient-panel.component';
import { AudioFilterPanel } from './audio-filter-panel.component';
import { AudioPanel } from './audio-panel.component';
import { ChaptersPanel } from './chapters-panel.component';
import type { View } from './entries';
import type { SubtitleGenBundle } from './gen';
import { QualityPanel } from './quality-panel.component';
import { ReportPanel } from './report-panel.component';
import { SpeedPanel } from './speed-panel.component';
import { SubtitleAppearancePanel } from './subtitle-appearance-panel.component';
import { SubtitlesPanel } from './subtitles-panel.component';

export interface SubViewProps {
  view: View;
  controller: PlayerController;
  chapters: readonly Chapter[];
  tileAt: (sec: number) => StoryboardTile | null;
  appearance: SubtitleAppearance;
  onAppearanceChange: (p: Partial<SubtitleAppearance>) => void;
  subtitleGen: SubtitleGenBundle;
  onReport?: (category: PlayerReportCategory) => Promise<void>;
  ambient?: AmbientLight;
  onBack: () => void;
  onClose: () => void;
  ref?: Ref<PanelHandle>;
}

function reportPanel(onReport: SubViewProps['onReport']) {
  return onReport ? <ReportPanel onReport={onReport} /> : null;
}

function enginePanel(c: PlayerController, onBack: () => void) {
  return c.engines ? (
    <QualityPanel
      qualities={c.engines}
      current={c.engineId ?? ''}
      onSelect={(id) => c.setEngine?.(id)}
      onBack={onBack}
    />
  ) : null;
}

function ambientPanel(ambient: SubViewProps['ambient'], onBack: () => void) {
  return ambient ? (
    <AmbientPanel value={ambient.mode} onSelect={ambient.choose} onBack={onBack} />
  ) : null;
}

export function SubView({
  view,
  controller: c,
  chapters,
  tileAt,
  appearance,
  onAppearanceChange,
  subtitleGen,
  onReport,
  ambient,
  onBack,
  onClose,
  ref,
}: Readonly<SubViewProps>) {
  switch (view) {
    case 'chapters':
      return (
        <ChaptersPanel
          chapters={chapters}
          cur={c.cur}
          tileAt={tileAt}
          onSelect={(chapter) => {
            c.seekTo(chapter.startMs / 1000);
            onClose();
          }}
        />
      );
    case 'quality':
      return (
        <QualityPanel
          qualities={c.qualities}
          current={c.qualityId}
          onSelect={(id) => c.setQuality(id)}
          onBack={onBack}
        />
      );
    // The engine picker is a quality picker: both pick one id from a labelled list.
    case 'engine':
      return enginePanel(c, onBack);
    case 'audio':
      return (
        <AudioPanel
          tracks={c.audioTracks}
          current={c.audioIndex}
          onSelect={(i) => c.setAudio(i)}
          onBack={onBack}
        />
      );
    case 'audioFilter':
      return (
        <AudioFilterPanel
          value={c.audioFilter}
          onSelect={(m) => c.setAudioFilter(m)}
          onBack={onBack}
        />
      );
    case 'subtitles':
      return (
        <SubtitlesPanel
          ref={ref}
          subs={c.subtitles}
          current={c.subtitleIndex}
          onSelect={(i) => c.setSubtitle(i)}
          gen={subtitleGen}
          onBack={onBack}
        />
      );
    case 'appearance':
      return (
        <SubtitleAppearancePanel appearance={appearance} onAppearanceChange={onAppearanceChange} />
      );
    case 'report':
      return reportPanel(onReport);
    case 'ambient':
      return ambientPanel(ambient, onBack);
    case 'speed':
      return <SpeedPanel rate={c.rate} onSelect={(r) => c.setRate(r)} onBack={onBack} />;
    default:
      return null;
  }
}
