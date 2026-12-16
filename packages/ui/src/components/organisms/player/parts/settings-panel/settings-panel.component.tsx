import { type StyleScope, sharedStyle, style, styles, useStyleScope } from '#ui/core';

// The right-side settings panel (§5).
//
// Two levels and nothing more: a MENU of every setting, and the ONE sub-view a
// menu row opens. What the menu contains lives in settings/entries, which panel
// each view opens lives in settings/SubView, and the panel itself is what you
// see here - the scrim, the surface, the title line, and where the keys go.
//
// The panel is a navigator of its own, opened over the chrome the way a dialog
// opens over a screen: the remote walks its rows, and Back steps from a sub-view
// to the menu and from the menu out (`PanelHandle`).

import { type Ref, useCallback, useImperativeHandle, useRef, useState } from 'react';
import { Animated, Pressable } from 'react-native';
import { PANEL_MAX, scaler } from '#ui/components/organisms/player/lib/metrics';
import type { ControlId, PanelHandle } from '#ui/components/organisms/player/lib/nav';
import { playerStyle } from '#ui/components/organisms/player/lib/style';
import type { AmbientLight } from '#ui/components/organisms/player/lib/ambient-light';
import type { SubtitleAppearance } from '#ui/components/organisms/player/lib/subtitle-appearance';
import { VIRTUAL_FOCUS } from '#ui/lib/player/virtual-focus';
import type { Chapter, PlayerController } from '#ui/components/organisms/player/types';

import { useStyles } from '#ui/core/styles';
import { FocusScroll } from '#ui/lib/scroll/focus-scroll.component';
import { FocusScope, useLockFocusBehind } from '#ui/lib/focus/focus-scope.component';
import { usePanelTravel } from '#ui/lib/player/panel-travel.hook';
import { useT } from '#ui/services/i18n';
import type { StoryboardTile } from '#ui/services/storyboard.hook';
import type { PlayerReportCategory } from '../../media-types';
import { menuEntries, movedEntries, panelTitle, type View } from './settings/entries';
import type { SubtitleGenBundle } from './settings/gen';
import { MenuList } from './settings/menu-list.component';
import { SubView } from './settings/sub-view.component';
import { TitleBar } from './settings/title-bar.component';

interface SettingsPanelProps {
  controller: PlayerController;
  /** The film's own chapters. Two or more grow a Chapters row that lists them. */
  chapters?: readonly Chapter[];
  /** The storyboard frame at a second, for each chapter's picture. */
  tileAt?: (sec: number) => StoryboardTile | null;
  /** Controls the transport row had no room for (see ../lib/metrics). The panel
   *  grows a row for each, so a narrow window moves them here instead of losing
   *  them. Empty on any stage wide enough for the whole row. */
  overflow?: readonly ControlId[];
  /** Run one of those controls. The player closes the panel first: pip, cast
   *  and the next episode all change what is on screen behind it. */
  onControl?: (id: ControlId) => void;
  appearance: SubtitleAppearance;
  onAppearanceChange: (p: Partial<SubtitleAppearance>) => void;
  statsOn: boolean;
  onToggleStats: () => void;
  subtitleGen: SubtitleGenBundle;
  /** Report a problem with what is playing. The menu grows the row only when the
   *  host provides this, so a surface with its own reporting flow (or none) is
   *  unaffected. */
  onReport?: (category: PlayerReportCategory) => Promise<void>;
  /** The glow around the picture. The menu grows its row only when the stage can draw one. */
  ambient?: AmbientLight;
  /** The panel's width in px, from `panelGeometry` - the whole stage once a 44%
   *  panel would be too narrow to read. */
  width?: number;
  /** The panel covers the stage, so there is no scrim left to tap. */
  covers?: boolean;
  /** The chrome's scale (see ../lib/metrics). 1 on a television stage. */
  scale?: number;
  /** Open straight into a sub-view (the Audio / Subtitles cluster quick-access). */
  initialView?: View;
  /** False while the panel is leaving: it stays mounted for the exit, and the
   *  picture expands from under it rather than from under nothing. */
  shown?: boolean;
  onClose: () => void;
  ref?: Ref<PanelHandle>;
}

const veilDefinition = styles({
  box: { position: 'absolute', top: 0, bottom: 0, start: 0, zIndex: 41 },
  live: { pointerEvents: 'auto' },
  inert: { pointerEvents: 'none' },
});

const SCROLL = style({ flex: true });

const veilTo = (end: number | string, scope: StyleScope) =>
  sharedStyle(`settings:veil:${end}`, { end }, scope);

const panelWidth = (width: number | string, scope: StyleScope) =>
  sharedStyle(`settings:panel:${width}`, { width, maxWidth: PANEL_MAX }, scope);

const panelPad = (x: number, y: number, scope: StyleScope) =>
  sharedStyle(`settings:pad:${x}:${y}`, { paddingHorizontal: x, paddingVertical: y }, scope);
const NO_CHAPTERS: readonly Chapter[] = [];
const NO_TILE = () => null;

export function SettingsPanel({
  controller,
  chapters = NO_CHAPTERS,
  tileAt = NO_TILE,
  appearance,
  onAppearanceChange,
  statsOn,
  onToggleStats,
  subtitleGen,
  onReport,
  ambient,
  overflow,
  onControl,
  width,
  covers,
  scale = 1,
  initialView,
  shown = true,
  onClose,
  ref,
}: Readonly<SettingsPanelProps>) {
  const playerStyleScoped = useStyles(playerStyle);

  const scope = useStyleScope();

  const veil = useStyles(veilDefinition);

  const t = useT();
  const px = scaler(scale);
  const travel = usePanelTravel(shown, width ?? PANEL_MAX);
  const [view, setView] = useState<View>(initialView ?? 'menu');
  // Stable: the imperative handle depends on it, and a fresh arrow per render
  // would rebuild that handle on every keystroke.
  const backToMenu = useCallback(() => setView('menu'), []);

  // Moved controls come FIRST: they are the reason the panel opened on a narrow
  // window, and burying them would make "the cast button disappeared" true.
  const moved = movedEntries(t, overflow ?? [], {
    muted: Boolean(controller.muted),
    onControl,
  });
  const entries = [
    ...moved,
    ...menuEntries(t, controller, {
      statsOn,
      onToggleStats,
      canReport: Boolean(onReport),
      chapters,
      ambient,
      go: setView,
    }),
  ];

  useLockFocusBehind(shown);
  const subRef = useRef<PanelHandle>(null);
  useImperativeHandle(
    ref,
    () => ({
      onKey: (key) => {
        if (key !== 'Back') {
          return false;
        }
        if (subRef.current?.onKey(key)) {
          return true;
        }
        if (view === 'menu') {
          onClose();
        } else {
          backToMenu();
        }
        return true;
      },
    }),
    [view, onClose, backToMenu],
  );

  return (
    <>
      {/* Press-to-close scrim (mirrors Back for a pointer, §15). `right` matches
          exactly what the panel leaves behind, not a 56% that only agreed with
          the panel at its design width. */}
      <Pressable
        {...VIRTUAL_FOCUS}
        accessibilityRole="button"
        accessibilityLabel={t('common.close')}
        onPress={onClose}
        style={[veil.box, veilTo(width ?? '44%', scope), shown ? veil.live : veil.inert]}
      />
      <Animated.View style={[playerStyleScoped.panel, panelWidth(width ?? '44%', scope), travel]}>
        <FocusScope bridge={false} active={shown} entryKey={view}>
          <FocusScroll
            style={SCROLL}
            contentStyle={panelPad(px(58), px(56), scope)}
            reveal="nearest"
            offsetFromStart={px(12)}
          >
            <TitleBar
              title={panelTitle(view, entries, t)}
              back={view === 'menu' ? undefined : backToMenu}
              onClose={covers ? onClose : undefined}
              px={px}
            />

            {view === 'menu' ? (
              <MenuList entries={entries} moved={moved.length} px={px} />
            ) : (
              <SubView
                ref={subRef}
                view={view}
                controller={controller}
                chapters={chapters}
                tileAt={tileAt}
                appearance={appearance}
                onAppearanceChange={onAppearanceChange}
                subtitleGen={subtitleGen}
                onReport={onReport}
                ambient={ambient}
                onBack={backToMenu}
                onClose={onClose}
              />
            )}
          </FocusScroll>
        </FocusScope>
      </Animated.View>
    </>
  );
}
