import { scaler } from '#ui/components/organisms/player/lib/metrics';
import { useT } from '#ui/services/i18n';
import { menuEntries, panelTitle } from './settings/entries';
import { MenuList } from './settings/menu-list.component';
import { movedEntries } from './settings/moved-entries';
import { PanelSurface } from './settings/panel-surface.component';
import { usePanelView } from './settings/panel-view.hook';
import { SubView } from './settings/sub-view.component';
import type { SettingsPanelProps } from './settings-panel-props';

/**
 * The right-side settings panel (§5): a menu of every setting, and the one
 * sub-view a menu row opens. It is a navigator of its own, opened over the chrome
 * the way a dialog opens over a screen: the remote walks its rows, and Back steps
 * from a sub-view to the menu and from the menu out (`PanelHandle`).
 */
export function SettingsPanel(props: Readonly<SettingsPanelProps>) {
  const { width, covers, scale = 1, shown = true, initialView = 'menu', ref, ...settings } = props;
  const { onClose } = settings;
  const t = useT();
  const px = scaler(scale);
  const { view, open, backToMenu, stepBack, subRef } = usePanelView({ initialView, onClose, ref });
  const entries = menuEntries(settings, t, open);

  return (
    <PanelSurface
      width={width}
      shown={shown}
      entryKey={view}
      title={panelTitle(view, entries, t)}
      back={view === 'menu' ? undefined : stepBack}
      close={covers ? onClose : undefined}
      px={px}
      onClose={onClose}
    >
      {view === 'menu' ? (
        <MenuList moved={movedEntries(settings, t)} settings={entries} px={px} />
      ) : (
        <SubView {...settings} ref={subRef} view={view} onBack={backToMenu} />
      )}
    </PanelSurface>
  );
}
