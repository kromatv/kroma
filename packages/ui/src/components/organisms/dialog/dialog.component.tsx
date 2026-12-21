// The modal panel (confirmations, PIN entry, track pickers), on all four targets.
// On a TV it locks the navigator behind it and mounts its own, so the remote
// cannot reach (or fire OK on) anything under the panel.

import { type ReactNode, useId, useMemo, useRef } from 'react';
import { useWindowDimensions, type View } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { DismissBackdrop } from '#ui/lib/overlay/dismiss-backdrop.component';
import { useFocusNav } from '#ui/lib/focus/focus-nav.hook';
import { useInsideFocusScope } from '#ui/lib/focus/focus-presence';
import { FocusScope, useLockFocusBehind } from '#ui/lib/focus/focus-scope.component';
import { Modal } from '#ui/lib/overlay/modal.component';
import { useModalPortalRepair } from '#ui/lib/overlay/modal-portal.hook';
import { useOverlay, useOverlayHost } from '#ui/lib/overlay/overlay-host.component';
import { namingProps } from '#ui/lib/a11y/naming-props';
import { ScopeCarrier } from '#ui/lib/overlay/scope-carrier.component';
import { PlacedBands } from '#ui/lib/surface/surface-band.component';
import { useScrollLock } from '#ui/lib/overlay/scroll-lock';
import { sortParts } from '#ui/lib/parts/parts';
import { surfaceBands } from '#ui/lib/surface/surface-bands';
import { useSafeInsets } from '#ui/lib/layout/safe-insets';
import {
  dialogPad,
  SURFACE_WIDTH,
  type SurfaceWidth,
  surfaceFrame,
} from '#ui/lib/surface/surface-shell';
import { Actions } from './dialog-actions.component';
import { useDialogEntryFocus } from './dialog-entry-focus.hook';
import { Footer, Header, Media, Panel, type Shell, ShellContext } from './dialog-parts.component';

interface DialogRootProps {
  open: boolean;
  onClose?: () => void;
  title?: string;
  description?: string;
  /** The panel's bands: a `<Dialog.Header>`, a `<Dialog.Panel>` and a
   *  `<Dialog.Footer>`, each optional, and a `<Dialog.Media>` that heads the
   *  header the Root draws. Anything else is the panel's content. */
  children?: ReactNode;
  /** The panel's step on the kit's width ladder, named for the densest thing it
   *  holds rather than measured in pixels. See {@link SURFACE_WIDTH}. */
  width?: SurfaceWidth;
  /** Take the full height the window allows, so content that changes height
   *  (a tabbed list) does not move the header under the pointer. */
  fullHeight?: boolean;
  /** Panel padding, defaulting to the step the window is wide enough for (see
   *  {@link dialogPad}). 0 hands the surface to content that owns its own
   *  layout (a routed detail sheet); such a dialog names itself via `title`
   *  even though nothing visible renders it. */
  pad?: number;
  /** Keep `title` as the accessible name only; the visible header is the
   *  content's own. */
  titleHidden?: boolean;
}

function Root({
  open,
  onClose,
  title,
  description,
  children,
  width = 'md',
  fullHeight = false,
  pad,
  titleHidden = false,
}: Readonly<DialogRootProps>) {
  // react-native-web's Modal loses its portal container under StrictMode, and a
  // dialog that never appears is the symptom. See lib/modal-portal.web.
  useModalPortalRepair(open);
  useScrollLock(open);
  // Called here, not in the panel: the lock has to reach the navigator the
  // dialog was opened FROM.
  useLockFocusBehind(open);
  const navigated = useInsideFocusScope();
  // A <Modal> renders in a view controller of its own, where the screen's remote
  // bridge can go quiet; inside the overlay host it does not. See <FocusScope>.
  const hosted = useOverlayHost();
  const surface = open ? (
    <DialogSurface
      onClose={onClose}
      width={width}
      fullHeight={fullHeight}
      pad={pad}
      titleHidden={titleHidden}
      title={title}
      description={description}
      trapped={navigated}
      bridge={!hosted}
    >
      {children}
    </DialogSurface>
  ) : null;
  // A TV mounts an <OverlayHost> and renders the panel there: a <Modal>'s view
  // controller never receives a press, because this app's focus is virtual and
  // the system focus engine has no reason to move into it.
  useOverlay(surface);
  if (!open || hosted) {
    return null;
  }
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <ScopeCarrier>{surface}</ScopeCarrier>
    </Modal>
  );
}

// Split out so `useFocusNav` mounts WITH the panel: that arms the press guard
// and moves focus into the dialog exactly as a screen transition would.
function DialogSurface({
  onClose,
  width,
  fullHeight,
  pad,
  title,
  titleHidden,
  description,
  trapped,
  bridge,
  children,
}: Readonly<
  Omit<DialogRootProps, 'open'> & {
    width: SurfaceWidth;
    fullHeight: boolean;
    trapped: boolean;
    bridge: boolean;
  }
>) {
  const s = useStyles(sDefinition);

  useFocusNav({ onBack: onClose });
  const windowWidth = useWindowDimensions().width;
  const frame = surfaceFrame(windowWidth, useSafeInsets());
  const padding = pad ?? dialogPad(windowWidth);
  const box = useRef<View>(null);
  useDialogEntryFocus(box);
  const titleId = useId();
  const descriptionId = useId();
  const showsTitle = Boolean(title) && !titleHidden;
  const [media, bands] = sortParts(children, Media);
  const {
    header: headerPart,
    panel: panelPart,
    footer: footerPart,
    loose,
    unplaced,
  } = surfaceBands(bands, { header: Header, panel: Panel, footer: Footer });
  const header =
    headerPart ?? defaultHeader({ showsTitle, title, description, titleId, descriptionId, media });
  const hasHeader = Boolean(header);
  const hasFooter = Boolean(footerPart);
  const shell = useMemo<Shell>(
    () => ({ pad: padding, hasHeader, hasFooter }),
    [padding, hasHeader, hasFooter],
  );
  // By reference only when this panel rendered the node carrying the id: a
  // composed <Dialog.Header> replaces the fallback, and those ids go with it.
  const namesOwnTitle = !headerPart && showsTitle;
  const naming = namingProps({
    title,
    titleId: namesOwnTitle ? titleId : undefined,
    descriptionId: !headerPart && description ? descriptionId : undefined,
  });
  const panel = (
    <Box flex center bg="overlay" {...frame}>
      <DismissBackdrop onPress={onClose} />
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
        {...naming}
      >
        <ShellContext value={shell}>
          <PlacedBands surface="Dialog" unplaced={unplaced}>
            {header}
            {panelPart ?? <Panel>{loose}</Panel>}
            {footerPart}
          </PlacedBands>
        </ShellContext>
      </Box>
    </Box>
  );
  return trapped ? (
    <FocusScope style={s.fill} bridge={bridge}>
      {panel}
    </FocusScope>
  ) : (
    panel
  );
}

function defaultHeader(at: {
  showsTitle: boolean;
  title: string | undefined;
  description: string | undefined;
  titleId: string;
  descriptionId: string;
  media: ReactNode[];
}): ReactNode {
  if (!at.showsTitle && !at.description && at.media.length === 0) {
    return null;
  }
  return (
    <Header>
      {at.media}
      {at.showsTitle ? (
        <Text nativeID={at.titleId} variant="h2">
          {at.title}
        </Text>
      ) : null}
      {at.description ? (
        <Text nativeID={at.descriptionId} color="textMuted" variant="body">
          {at.description}
        </Text>
      ) : null}
    </Header>
  );
}

const FOCUS_SCOPE = { focusScope: '' } as const;

const sDefinition = styles({
  fill: { flex: true },
});

/**
 * The modal panel. The Root takes `title` / `description`, which name it to
 * assistive tech and draw the ordinary header; the parts arrange a panel that
 * needs a header of its own, or a footer:
 *
 * ```tsx
 * <Dialog.Root open onClose={close} title="Supprimer">
 *   <Text>…</Text>
 *   <Dialog.Footer><Dialog.Actions … /></Dialog.Footer>
 * </Dialog.Root>
 *
 * <Dialog.Root open onClose={close}>
 *   <Dialog.Header>…</Dialog.Header>
 *   <Dialog.Panel>…</Dialog.Panel>
 *   <Dialog.Footer><Dialog.Actions … /></Dialog.Footer>
 * </Dialog.Root>
 * ```
 *
 * Either way only `Panel` scrolls; the header and the footer stay put. A
 * `Media` written as a direct child heads the header the Root draws.
 * `Footer` is the pinned shelf and `Actions` is the row of controls, so the two
 * nest rather than compete.
 */
const Dialog = { Root, Header, Panel, Footer, Actions, Media };

export type { DialogMediaProps, DialogMediaTone } from './dialog-parts.component';
export type { DialogRootProps };
export { Dialog };
