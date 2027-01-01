import type { PlayerView } from './hooks/use-player-root.hook';
import { sideGutter } from './lib/metrics';
import type { ControlId } from './lib/nav';
import { PostPlay } from './parts/post-play';
import { SettingsPanel } from './parts/settings-panel';
import { UpNextSheet, type UpNextItem } from './parts/up-next-sheet';

interface PlayerSheetsProps {
  player: PlayerView;
}

function NextSheet({ player }: Readonly<PlayerSheetsProps>) {
  const { slots, layout, nav, chrome, panelRef } = player;
  const { data, onPlay } = slots.upNext;
  return (
    <UpNextSheet
      ref={chrome.sheetOpen ? panelRef : null}
      data={data}
      open={chrome.sheetOpen}
      revealed={chrome.peek !== 0 || chrome.sheetOpen}
      peek={chrome.peek}
      gutter={sideGutter(layout.metrics.scale)}
      onOpen={() => nav.openOverlay('sheet')}
      onClose={nav.closeOverlay}
      onPlay={(item: UpNextItem) => onPlay?.(item)}
    />
  );
}

// Close first: each of these changes what is on screen, and the panel would hide it.
function runOverflow(nav: PlayerView['nav'], id: ControlId): void {
  nav.closeOverlay();
  nav.activate(id);
}

function Settings({ player }: Readonly<PlayerSheetsProps>) {
  const { c, slots, layout, nav, chrome, settings, ambient, panelRef } = player;
  const { chapterTrack, statsOn, setStatsOn } = player;
  const { panel, metrics } = layout;
  return (
    <SettingsPanel
      key={settings.run}
      ref={panelRef}
      shown={settings.shown}
      initialView={chrome.settingsView}
      {...panel}
      scale={metrics.scale}
      controller={c}
      chapters={chapterTrack.listed}
      tileAt={slots.transport.tileAt}
      onScreen={slots.onScreen.data}
      onPerson={slots.onScreen.onPerson}
      appearance={slots.subtitles.appearance}
      onAppearanceChange={slots.subtitles.onAppearanceChange}
      statsOn={statsOn}
      onToggleStats={() => setStatsOn((shown) => !shown)}
      subtitleGen={slots.subtitles.gen}
      onReport={slots.report?.onReport}
      ambient={ambient.light}
      overflow={metrics.overflow}
      onControl={(id) => runOverflow(nav, id)}
      onClose={nav.closeOverlay}
    />
  );
}

/** What covers the controls: the up-next sheet, the settings panel, and the end screen
 *  once the film called `title` is over. */
export function PlayerSheets({ player, title }: Readonly<PlayerSheetsProps & { title: string }>) {
  const { slots, ending, layout } = player;
  const offer = slots.postPlay.item;
  return (
    <>
      <NextSheet player={player} />
      {player.settings.mounted ? <Settings player={player} /> : null}
      {ending.over && offer ? (
        <PostPlay
          item={offer}
          finished={title}
          stageWidth={layout.stageSize.width}
          onPlay={ending.playOffer}
          onHome={ending.goHome}
        />
      ) : null}
    </>
  );
}
