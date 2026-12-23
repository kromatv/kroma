import type { ComponentProps } from 'react';
import { vi } from 'vitest';
import { DEFAULT_SUB_APPEARANCE } from '#ui/components/organisms/player/lib/subtitle-appearance';
import { fakeController } from '#ui/components/organisms/player/player.fixture';
import type { PlayerController } from '#ui/components/organisms/player/types';
import type { SubtitleGenBundle } from './settings/gen';
import type { SettingsPanel } from './settings-panel.component';

/** A player that offers nothing, so a test reads the panel's own rows. */
export function controller(over: Partial<PlayerController> = {}): PlayerController {
  return fakeController({
    cur: 0,
    qualities: [],
    qualityId: '',
    setQuality: vi.fn(),
    audioTracks: [],
    setAudio: vi.fn(),
    audioFilterSupported: false,
    setAudioFilter: vi.fn(),
    subtitles: [],
    setSubtitle: vi.fn(),
    setRate: vi.fn(),
    ...over,
  });
}

export function genBundle(over: Partial<SubtitleGenBundle> = {}): SubtitleGenBundle {
  return {
    canCreate: false,
    canDelete: true,
    caps: null,
    pending: [],
    onCancel: vi.fn(),
    onDelete: vi.fn(),
    onStart: vi.fn(),
    ...over,
  };
}

export const GEN = genBundle();
export const APPEARANCE = DEFAULT_SUB_APPEARANCE;

type PanelProps = ComponentProps<typeof SettingsPanel>;

export function panelProps(over: Partial<PanelProps> = {}): PanelProps {
  return {
    controller: controller(),
    appearance: APPEARANCE,
    onAppearanceChange: vi.fn(),
    statsOn: false,
    onToggleStats: vi.fn(),
    subtitleGen: GEN,
    onClose: vi.fn(),
    ...over,
  };
}
