import type { usePlayerNav } from './hooks/use-player-nav.hook';
import { CONTROLS_FOOT, scaler, TOP_ROW_FOOT, TRANSPORT_HEIGHT } from './lib/metrics';
import { PEEK_HEIGHT, type UpNextData } from './parts/up-next-sheet';

const SKIP_GAP = 24;
const SKIP_REST = 56;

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
  const peekWanted = !over && nav.revealed && hasUpNext(upNext) && !settingsShrink && !nav.overlay;
  const chromeShown = !over && nav.revealed && !nav.overlay;
  return { settingsOpen, sheetOpen, settingsShrink, peekWanted, chromeShown };
}

function fitsHeight(needed: number, stageHeight: number): boolean {
  return stageHeight <= 0 || needed <= stageHeight;
}

interface ControlsNow {
  peekWanted: boolean;
  chromeShown: boolean;
  transportHeight: number;
  stageHeight: number;
  scale: number;
}

/** Whether the up-next peek shows, and how far up from the foot of the stage
 *  the controls stand, the skip pill floats and the cues keep clear. The peek
 *  gives way on a stage too short to hold it under the transport and the top
 *  bar, as a phone's picture above a docked panel is. */
function controlEdges({
  peekWanted,
  chromeShown,
  transportHeight,
  stageHeight,
  scale,
}: Readonly<ControlsNow>) {
  const px = scaler(scale);
  const transport = transportHeight || px(TRANSPORT_HEIGHT);
  const peekVisible =
    peekWanted && fitsHeight(PEEK_HEIGHT + transport + px(TOP_ROW_FOOT), stageHeight);
  const bottomInset = peekVisible ? PEEK_HEIGHT : px(CONTROLS_FOOT);
  const clearance = bottomInset + transport + px(SKIP_GAP);
  return {
    peekVisible,
    bottomInset,
    introLift: chromeShown ? clearance : px(SKIP_REST),
    cueClearance: chromeShown ? clearance : 0,
  };
}

export { controlEdges, deriveChrome, hasUpNext, initialSettingsView };
