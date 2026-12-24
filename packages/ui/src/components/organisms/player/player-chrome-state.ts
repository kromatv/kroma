import type { PlayerNav } from './hooks/use-player-nav.hook';
import type { StageLayout } from './hooks/use-stage-layout.hook';
import { CONTROLS_FOOT, scaler, topRowFoot, TRANSPORT_HEIGHT } from './lib/metrics';
import { PEEK_HEIGHT, PEEK_TITLE_HEIGHT, type UpNextData } from './parts/up-next-sheet';

const SKIP_GAP = 24;
const SKIP_REST = 56;

const PICTURE_ROOM = 120;

const QUICK_VIEWS = ['audio', 'subtitles', 'chapters'] as const;

interface ChromeNow {
  nav: Pick<PlayerNav, 'revealed' | 'overlay'>;
  upNext: UpNextData;
  /** The film ended and the end screen has the stage. */
  over: boolean;
  layout: Pick<StageLayout, 'stageSize' | 'metrics' | 'panel' | 'transportHeight'>;
}

function hasUpNext(data: UpNextData): boolean {
  return data.nextEpisodes.length + data.recommendations.length > 0;
}

function peekFor(free: number, stageHeight: number): number {
  if (stageHeight <= 0 || free >= PEEK_HEIGHT + PICTURE_ROOM) {
    return PEEK_HEIGHT;
  }
  return free >= PEEK_TITLE_HEIGHT ? PEEK_TITLE_HEIGHT : 0;
}

const showsControls = ({ nav, over }: ChromeNow): boolean => !over && nav.revealed && !nav.overlay;

/** Whether the controls and the up-next peek show, and how far up from the foot of the
 *  stage the controls stand, the skip pill floats and the cues keep clear. */
function controlEdges(now: ChromeNow) {
  const { upNext, layout } = now;
  const { scale } = layout.metrics;
  const px = scaler(scale);
  const shown = showsControls(now);
  const transport = layout.transportHeight || px(TRANSPORT_HEIGHT);
  const { height } = layout.stageSize;
  const free = height - transport - topRowFoot(scale);
  const peek = shown && hasUpNext(upNext) ? peekFor(free, height) : 0;
  const bottomInset = peek || px(CONTROLS_FOOT);
  const clearance = bottomInset + transport + px(SKIP_GAP);
  return {
    shown,
    peek,
    bottomInset,
    introLift: shown ? clearance : px(SKIP_REST),
    cueClearance: shown ? clearance : 0,
  };
}

/** Which panel is open, and whether the picture gives it room by shrinking to a card. */
function openPanel({ nav, layout }: ChromeNow) {
  const quickView = QUICK_VIEWS.find((view) => view === nav.overlay);
  const settingsOpen = nav.overlay === 'settings' || quickView !== undefined;
  return {
    sheetOpen: nav.overlay === 'sheet',
    settingsOpen,
    settingsShrink: settingsOpen && !layout.panel.covers,
    settingsView: quickView ?? ('menu' as const),
  };
}

/** What the chrome draws right now, and where. */
function chromeState(now: ChromeNow) {
  return { ...controlEdges(now), ...openPanel(now) };
}

export { chromeState, hasUpNext };
