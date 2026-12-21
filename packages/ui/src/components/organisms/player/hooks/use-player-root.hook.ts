import { useHeldSeek } from '@kromatv/core/react';
import { type ReactNode, useMemo, useRef, useState } from 'react';
import { Dimensions, type LayoutChangeEvent } from 'react-native';

import { usePlayerKeys } from '#ui/lib/player/use-player-keys.hook';
import { usePlayerAmbient } from '../lib/ambient-light';
import { volumeStep } from '../lib/fmt';
import { chromeMetrics, panelGeometry, scaler, TRANSPORT_HEIGHT } from '../lib/metrics';
import { type ControlId, controlOrder, type PanelHandle } from '../lib/nav';
import { usePanelSlide } from '../lib/panel-slide.hook';
import { DEFAULT_SUB_APPEARANCE } from '../lib/subtitle-appearance';
import { PEEK_HEIGHT, type UpNextData, type UpNextItem } from '../parts/up-next-sheet';
import type { SubtitleGenBundle } from '../parts/settings-panel/settings/gen';
import type { StageFlash } from '../parts/stage-flash';
import { deriveChrome, hasUpNext, initialSettingsView } from '../player-chrome-state';
import { playerInputHandlers } from '../player-input';
import { sortSlots } from '../player-parts';
import type { PlayerCreditsProps } from '../player-settings.component';
import type {
  PlayerCloseReason,
  PlayerController,
  PlayerFlags,
  PlayerCloseDetails,
} from '../types';
import { useChapterTrack } from './use-chapter-track.hook';
import { useIdleCursor } from './use-idle-cursor.hook';
import { usePlayerEnding } from './use-player-ending.hook';
import { usePlayerNav } from './use-player-nav.hook';
import { useResumeNotice } from './use-resume-notice.hook';
import { useSeekNudge } from './use-seek-nudge.hook';
import { useVolumeFlash } from './use-volume-flash.hook';

interface UsePlayerRootArgs {
  controller: PlayerController;
  flags: PlayerFlags;
  active?: boolean;
  onCast?: () => void;
  onClose: (details: PlayerCloseDetails) => void;
  children?: ReactNode;
}

const NO_UP_NEXT: UpNextData = { nextEpisodes: [], recommendations: [] };
const NO_CREDITS: PlayerCreditsProps = {};
const NO_TILE = () => null;
const NO_APPEARANCE_CHANGE = () => undefined;
const NO_SUBTITLE_GEN: SubtitleGenBundle = {
  canCreate: false,
  canDelete: false,
  caps: null,
  pending: [],
  onCancel: () => undefined,
  onDelete: () => undefined,
  onStart: () => undefined,
};

const SKIP_GAP = 24;
const SKIP_REST = 56;

function usePlayerRoot({
  controller,
  flags,
  active,
  onCast,
  onClose,
  children,
}: Readonly<UsePlayerRootArgs>) {
  const c = useHeldSeek(controller);
  const slots = useMemo(() => sortSlots(children), [children]);
  const upNext = slots.upNext?.data ?? NO_UP_NEXT;
  const onPlayItem = slots.upNext?.onPlay;
  const creditsPart = slots.credits ?? NO_CREDITS;
  const { markers, onPlay: onPlayNext } = creditsPart;
  const nextTitle = creditsPart.next ?? null;
  const postPlay = slots.postPlay?.item ?? null;
  const onGoHome = slots.postPlay?.onHome;
  const introActive = slots.skipIntro?.active;
  const onSkipIntro = slots.skipIntro?.onSkip;
  const appearance = slots.subtitles?.appearance ?? DEFAULT_SUB_APPEARANCE;
  const onAppearanceChange = slots.subtitles?.onAppearanceChange ?? NO_APPEARANCE_CHANGE;
  const subtitleGen = slots.subtitles?.gen ?? NO_SUBTITLE_GEN;
  const onReport = slots.report?.onReport;
  const tileAt = slots.transport?.tileAt ?? NO_TILE;
  // Seeded from the window so the first frame is not measured at zero, then kept
  // honest by the root's own layout. Read once rather than through
  // `useWindowDimensions`, which would subscribe to every resize event.
  const [stageSize, setStageSize] = useState(() => {
    const window = Dimensions.get('window');
    return { width: window.width, height: window.height };
  });
  const onStageLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    const next = { width: Math.round(width), height: Math.round(height) };
    setStageSize((prev) =>
      (prev.width === next.width && prev.height === next.height) || next.width <= 0 ? prev : next,
    );
  };
  const [statsOn, setStatsOn] = useState(false);
  const ambient = usePlayerAmbient(flags, c);
  const panelRef = useRef<PanelHandle>(null);
  const locked = slots.panel != null;
  const close = (reason: PlayerCloseReason) => onClose({ reason });
  const closeFromChrome = () => close('close');
  const notice = useResumeNotice({
    at: slots.resume?.at,
    cur: c.cur,
    playing: c.playing,
    waiting: c.waiting,
  });
  const startOver = () => {
    notice.dismiss();
    c.seekTo(0);
  };
  // The skip pill waits: it is the same corner as the resume prompt, and the
  // remote belongs to whichever of the two is drawn.
  const intro = onSkipIntro
    ? { active: introActive === true && !notice.shown, onSkip: onSkipIntro }
    : undefined;

  // Measured BEFORE the nav machine, which is then given the row that is drawn:
  // a shed control must not keep a focus stop.
  const row = useMemo(() => controlOrder(flags, Boolean(onPlayNext)), [flags, onPlayNext]);
  const metrics = useMemo(() => chromeMetrics(row, stageSize.width), [row, stageSize.width]);
  const px = scaler(metrics.scale);

  const seek = useSeekNudge(c);
  const chapterTrack = useChapterTrack(slots.transport?.chapters, markers, c.dur);
  const volumeFlash = useVolumeFlash();
  const volumeMax = c.volumeMax ?? 1;
  const setVolume = (level: number) => {
    c.setVolume(level);
    volumeFlash.show(level);
  };
  const flash: StageFlash | null = seek.burst ? { kind: 'seek', ...seek.burst } : volumeFlash.flash;
  const nav = usePlayerNav(
    c.playing,
    {
      togglePlay: c.togglePlay,
      seekNudge: seek.nudge,
      onNext: () => onPlayNext?.(),
      hasNext: Boolean(onPlayNext),
      sheetHasItems: hasUpNext(upNext),
      volumeNudge: (d) => setVolume(volumeStep(c.volume, d, volumeMax)),
      toggleMute: c.toggleMute,
      togglePip: c.togglePip,
      toggleFullscreen: c.toggleFullscreen,
      onCast,
      onExit: close,
    },
    metrics.controls,
  );

  useIdleCursor(flags.pointer && !nav.revealed);

  const ending = usePlayerEnding({
    controller: c,
    markers,
    postPlay,
    onPlayNext,
    onCancelNext: creditsPart.onCancel,
    cancelNextOn: creditsPart.cancelOn,
    onPlayItem,
    onGoHome,
    onLeave: () => close('ended'),
    onClearOverlay: nav.closeOverlay,
  });
  const credits = ending.credits;

  usePlayerKeys({
    active,
    nav,
    controller: c,
    flags,
    panelRef,
    locked,
    seekNudge: seek.nudge,
    setVolume,
    resume: { active: notice.shown, onBack: notice.dismiss },
    credits: { active: credits.show, onBack: credits.cancel },
    postPlay: { active: ending.over, onBack: ending.goHome },
  });

  const panel = useMemo(() => panelGeometry(stageSize.width), [stageSize.width]);

  const { settingsOpen, sheetOpen, settingsShrink, peekVisible, chromeShown } = deriveChrome(
    nav,
    upNext,
    panel.covers,
    ending.over,
  );
  const settings = usePanelSlide(settingsOpen);
  const initialView = initialSettingsView(nav.overlay);
  // Measured rather than assumed, and it falls back to the design height until
  // the first `onLayout` arrives.
  const [transportHeight, setTransportHeight] = useState(0);
  const onTransportLayout = (e: LayoutChangeEvent) => {
    const height = Math.round(e.nativeEvent.layout.height);
    setTransportHeight((prev) => (prev === height || height <= 0 ? prev : height));
  };
  const transport = transportHeight || px(TRANSPORT_HEIGHT);
  const bottomInset = peekVisible ? PEEK_HEIGHT : px(28);
  const clearance = bottomInset + transport + px(SKIP_GAP);
  const introLift = chromeShown ? clearance : px(SKIP_REST);
  const cueClearance = chromeShown ? clearance : 0;
  const input = playerInputHandlers(nav, c, flags, locked);

  const { openOverlay } = nav;
  const openSheet = () => openOverlay('sheet');
  const openChapters = () => openOverlay('chapters');
  // Close first: pip, cast and the next episode all change what is on screen, and
  // leaving the panel over it would hide the thing just asked for.
  const runOverflow = (id: ControlId) => {
    nav.closeOverlay();
    nav.activate(id);
  };
  const playUpNextItem = (item: UpNextItem) => onPlayItem?.(item);
  const seekNudge = (dir: -1 | 1) => seek.nudge(dir, 'hold');
  const volumeNudge = (dir: -1 | 1) => setVolume(volumeStep(c.volume, dir, volumeMax));

  return {
    c,
    slots,
    upNext,
    nextTitle,
    onPlayNext,
    postPlay,
    appearance,
    onAppearanceChange,
    subtitleGen,
    onReport,
    chapterTrack,
    openChapters,
    tileAt,
    stageSize,
    onStageLayout,
    statsOn,
    setStatsOn,
    ambient,
    panelRef,
    locked,
    closeFromChrome,
    notice,
    startOver,
    intro,
    metrics,
    flash,
    nav,
    credits,
    ending,
    input,
    settingsShrink,
    settings,
    initialView,
    panel,
    onTransportLayout,
    bottomInset,
    introLift,
    cueClearance,
    sheetOpen,
    peekVisible,
    chromeShown,
    openSheet,
    runOverflow,
    playUpNextItem,
    seekNudge,
    volumeNudge,
  };
}

export { usePlayerRoot };
