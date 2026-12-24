import { resolveStyles, styles, useStyleScope, useThemeVersion } from '@kromatv/ui/kit';
import { useState } from 'react';
import { FormSheet } from 'react-native-screens/experimental';
import { SheetFrameContext } from './sheet';
import { useSheetHandle } from './sheet-handle.hook';
import type { SheetModalProps } from './sheet-props';

const FULL_HEIGHT = 1;

function restingHeights(share: SheetModalProps['share']) {
  return share ? [Number.parseFloat(share) / 100, FULL_HEIGHT] : 'fitToContents';
}

/** The system's own sheet: iOS draws its edges, its grabber and what the page
 *  behind does while it is up. A sheet with a `share` rests there and pulls up
 *  to the full height. */
export function SystemSheet({
  ref,
  share,
  onPresent,
  onDismiss,
  children,
}: Readonly<SheetModalProps>) {
  const { open, close, gone } = useSheetHandle({ ref, onDismiss });
  const [drawn, setDrawn] = useState(false);
  const scope = useStyleScope();
  useThemeVersion();
  const left = () => {
    setDrawn(false);
    gone();
  };
  if (open && !drawn) {
    setDrawn(true);
  }
  return (
    <FormSheet
      isOpen={open}
      detents={restingHeights(share)}
      prefersGrabberVisible
      nativeContainerStyle={resolveStyles(sDefinition, scope).ground}
      onWillAppear={onPresent}
      onDismiss={left}
      onNativeDismiss={() => {
        close();
        left();
      }}
    >
      <SheetFrameContext value="system">{drawn ? children : null}</SheetFrameContext>
    </FormSheet>
  );
}

const sDefinition = styles({ ground: { bg: 'surface2' } });
