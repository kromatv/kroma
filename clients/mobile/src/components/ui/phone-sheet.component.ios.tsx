import { expoGlass } from '@kromatv/ui/expo-glass';
import { resolveStyles, styles, useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import { useState } from 'react';
import { FormSheet } from 'react-native-screens/experimental';
import { SheetFrameContext } from './sheet';
import { SheetWayOut } from './sheet-close.component';
import { useSheetHandle } from './sheet-handle.hook';
import type { SheetModalProps } from './sheet-props';

const FULL_HEIGHT = 1;

function restingHeights(share: SheetModalProps['share']) {
  return share ? [Number.parseFloat(share) / 100, FULL_HEIGHT] : 'fitToContents';
}

function usePresence({ ref, onDismiss }: Pick<SheetModalProps, 'ref' | 'onDismiss'>) {
  const { open, close, gone } = useSheetHandle({ ref, onDismiss });
  const [drawn, setDrawn] = useState(false);
  if (open && !drawn) {
    setDrawn(true);
  }
  const left = () => {
    setDrawn(false);
    gone();
  };
  const swipedAway = () => {
    close();
    left();
  };
  return { open, drawn, close, left, swipedAway };
}

/** The system's own sheet: iOS draws its edges, its grabber and what the page
 *  behind does while it is up, and its Liquid Glass where it has it, under a
 *  wash that keeps the text readable. A sheet with a `share` rests there and
 *  pulls up to the full height. */
export function PhoneSheet({
  share,
  onPresent,
  children,
  ...handle
}: Readonly<Omit<SheetModalProps, 'title' | 'width' | 'keyboard'>>) {
  const { open, drawn, close, left, swipedAway } = usePresence(handle);
  const scope = useStyleScope();
  useThemeVersion();
  return (
    <FormSheet
      isOpen={open}
      detents={restingHeights(share)}
      prefersGrabberVisible
      nativeContainerStyle={resolveStyles(sDefinition, scope)[expoGlass ? 'glass' : 'solid']}
      onWillAppear={onPresent}
      onDismiss={left}
      onNativeDismiss={swipedAway}
    >
      <SheetFrameContext value="system">
        <SheetWayOut close={close} slides>
          {drawn ? children : null}
        </SheetWayOut>
      </SheetFrameContext>
    </FormSheet>
  );
}

const sDefinition = styles({ solid: { bg: 'surface2' }, glass: { bg: 'surface2/88' } });
