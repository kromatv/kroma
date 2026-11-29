import type { usePlayerNav } from './hooks/use-player-nav.hook';
import type { UpNextData } from './parts/up-next-sheet';

const QUICK_VIEWS = ['audio', 'subtitles', 'chapters'] as const;

function initialSettingsView(overlay: string | null): (typeof QUICK_VIEWS)[number] | 'menu' {
  return QUICK_VIEWS.find((view) => view === overlay) ?? 'menu';
}

function hasUpNext(data: UpNextData): boolean {
  return data.nextEpisodes.length + data.recommendations.length > 0;
}

function deriveChrome(
  nav: ReturnType<typeof usePlayerNav>,
  upNext: UpNextData,
  panelCovers: boolean,
  over = false,
) {
  const settingsOpen = nav.overlay === 'settings' || initialSettingsView(nav.overlay) !== 'menu';
  const sheetOpen = nav.overlay === 'sheet';
  // Whether the picture is on the card, not HOW it got there: which hold the
  // card takes is the surface's business (see lib/surface-shrink).
  const settingsShrink = settingsOpen && !panelCovers;
  const peekVisible = !over && nav.revealed && hasUpNext(upNext) && !settingsShrink && !nav.overlay;
  const chromeShown = !over && nav.revealed && !nav.overlay;
  return { settingsOpen, sheetOpen, settingsShrink, peekVisible, chromeShown };
}

export { deriveChrome, hasUpNext, initialSettingsView };
