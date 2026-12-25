import type { ComponentType } from 'react';
import { Animated } from 'react-native';
import { useLangPrefs } from '#mobile/lib/lang-prefs.hook';
import { PlayerPanel } from '#mobile/player/player-panel.component';
import type { SheetView } from './sheet-menu.component';
import {
  AppearanceView,
  AudioView,
  FilterView,
  MenuView,
  QualityView,
  type SheetSubject,
  SpeedView,
  SubtitleView,
  type ViewProps,
} from './track-views.component';
import { useSheetView, useViewSlide } from './use-sheet-view.hook';

export type { SheetView };

const VIEWS: Record<SheetView, ComponentType<ViewProps>> = {
  menu: MenuView,
  quality: QualityView,
  audio: AudioView,
  audioFilter: FilterView,
  subtitles: SubtitleView,
  appearance: AppearanceView,
  speed: SpeedView,
};

export function TrackSheet({
  visible,
  initialView = 'menu',
  ...subject
}: Readonly<SheetSubject & { visible: boolean; initialView?: SheetView }>) {
  const prefs = useLangPrefs();
  const { view, show } = useSheetView({ visible, initialView });
  const slide = useViewSlide(view);
  const backToMenu = () => show('menu');
  const View = VIEWS[view];
  return (
    <PlayerPanel
      visible={visible}
      onClose={subject.onClose}
      onRequestClose={view === 'menu' ? subject.onClose : backToMenu}
    >
      <Animated.View style={slide}>
        <View {...subject} prefs={prefs} show={show} onBack={backToMenu} />
      </Animated.View>
    </PlayerPanel>
  );
}
