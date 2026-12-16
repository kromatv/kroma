import { DefaultFocus } from '@kromatv/spatial-nav/react';
import { type ReactNode, type RefObject, useId, useRef } from 'react';
import type { View } from 'react-native';
import { useDialogEntryFocus } from '#ui/components/organisms/dialog/dialog-entry-focus.hook';
import { BesidePopup } from '#ui/lib/popup/beside-popup.component';
import { useEscapeKey } from '#ui/lib/keys/escape-key.hook';
import { useFocusNav } from '#ui/lib/focus/focus-nav.hook';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import { FocusScope, useLockFocusBehind } from '#ui/lib/focus/focus-scope.component';
import type { AnchorAlign } from '#ui/lib/popup/place-beside';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { SURFACE_WIDTH, type SurfaceWidth } from '#ui/lib/surface/surface-shell';
import { PanelContext, useNavigationMenu, useNavigationMenuItem } from './navigation-menu-context';

const PAD = 6;

interface NavigationMenuPopupProps {
  /** A step on the overlay ladder. Absent, the panel is as wide as what it
   *  holds, up to `xs`. */
  width?: SurfaceWidth;
  /** Which end of the trigger the panel lines up with, defaulting to `start`. */
  align?: AnchorAlign;
  /** The <NavigationMenu.Link>s, stacked; a <Grid> sets them in columns. */
  children: ReactNode;
}

function usePanelKeys(box: RefObject<View | null>) {
  const { setValue } = useNavigationMenu('Popup');
  const navigated = useInsideFocusScope();
  const back = useStableCallback(() => setValue('', 'back'));
  useLockFocusBehind(navigated);
  useFocusNav({ onBack: back });
  useDialogEntryFocus(box);
  useEscapeKey(box, () => setValue('', 'escape'));
  return () => setValue('', 'outside');
}

function PanelScope({ children }: Readonly<{ children: ReactNode }>) {
  const navigated = useInsideFocusScope();
  if (!navigated) {
    return children;
  }
  return (
    <FocusScope bridge={false}>
      <DefaultFocus>{children}</DefaultFocus>
    </FocusScope>
  );
}

function Panel({ width, align = 'start', children }: Readonly<NavigationMenuPopupProps>) {
  const { anchor } = useNavigationMenuItem('Popup');
  const box = useRef<View>(null);
  const id = useId();
  const outside = usePanelKeys(box);
  return (
    <BesidePopup
      anchor={anchor}
      box={box}
      side="bottom"
      align={align}
      width={width ? SURFACE_WIDTH[width] : undefined}
      pad={PAD}
      nativeID={`${id}-panel`}
      onOutside={outside}
    >
      <PanelContext value={true}>
        <PanelScope>{children}</PanelScope>
      </PanelContext>
    </BesidePopup>
  );
}

/** The panel a trigger opens, under it and above the page. Under a D-pad it
 *  takes the remote until Back closes it. */
function Popup(props: Readonly<NavigationMenuPopupProps>) {
  const { open } = useNavigationMenuItem('Popup');
  return open ? <Panel {...props} /> : null;
}

export type { NavigationMenuPopupProps };
export { Popup };
