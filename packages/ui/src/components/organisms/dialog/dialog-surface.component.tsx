import { type RefObject, useRef } from 'react';
import { useWindowDimensions, type View } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { namingProps } from '#ui/lib/a11y/naming-props';
import { useFocusNav } from '#ui/lib/focus/focus-nav.hook';
import { useSafeInsets } from '#ui/lib/layout/safe-insets';
import { DismissBackdrop } from '#ui/lib/overlay/dismiss-backdrop.component';
import { type FocusHold, HeldFocus } from '#ui/lib/overlay/held-focus.component';
import { PlacedBands } from '#ui/lib/surface/surface-band.component';
import { dialogPad, SURFACE_WIDTH, surfaceFrame } from '#ui/lib/surface/surface-shell';
import { WayOutScope } from '#ui/lib/surface/way-out';
import { useDialogBands } from './dialog-bands.hook';
import { useDialogEntryFocus } from './dialog-entry-focus.hook';
import { ShellContext } from './dialog-parts.component';
import type { DialogRootProps } from './dialog-props';

const FOCUS_SCOPE = { focusScope: '' } as const;

type PanelProps = Omit<DialogRootProps, 'open' | 'onClose'>;

interface PanelBoxProps extends PanelProps {
  box: RefObject<View | null>;
  pad: number;
}

function PanelBox({ box, pad, width = 'md', fullHeight, ...content }: Readonly<PanelBoxProps>) {
  const { header, panel, footer, unplaced, naming, shell } = useDialogBands({ ...content, pad });
  return (
    <Box
      ref={box}
      w={SURFACE_WIDTH[width]}
      h={fullHeight ? '100%' : undefined}
      maxW="100%"
      maxH="100%"
      bg="surface2"
      radius="xl"
      border="borderStrong"
      overflow="hidden"
      dataSet={FOCUS_SCOPE}
      role="dialog"
      aria-modal
      {...namingProps(naming)}
    >
      <ShellContext value={shell}>
        <PlacedBands surface="Dialog" unplaced={unplaced}>
          {header}
          {panel}
          {footer}
        </PlacedBands>
      </ShellContext>
    </Box>
  );
}

type DialogSurfaceProps = PanelProps & FocusHold & Pick<DialogRootProps, 'onClose'>;

/** The panel over its scrim. Apart from the Root so that `useFocusNav` mounts
 *  WITH it: that arms the press guard and moves the focus in, as a screen
 *  transition would. */
export function DialogSurface({
  onClose,
  trapped,
  bridge,
  pad,
  ...panel
}: Readonly<DialogSurfaceProps>) {
  useFocusNav({ onBack: onClose });
  const windowWidth = useWindowDimensions().width;
  const frame = surfaceFrame(windowWidth, useSafeInsets());
  const box = useRef<View>(null);
  useDialogEntryFocus(box);
  return (
    <HeldFocus trapped={trapped} bridge={bridge}>
      <Box flex center bg="overlay" {...frame}>
        <DismissBackdrop onPress={onClose} />
        <WayOutScope onClose={onClose}>
          <PanelBox {...panel} box={box} pad={pad ?? dialogPad(windowWidth)} />
        </WayOutScope>
      </Box>
    </HeldFocus>
  );
}
