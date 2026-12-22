import type { ReactNode, RefObject } from 'react';
import { Pressable, type View } from 'react-native';
import { Box, type BoxProps } from '#ui/components/atoms/box';
import { PANEL_BACKDROP, PANEL_SHELL } from '#ui/lib/popup/anchored-panel';
import { useBesidePlacement } from '#ui/lib/popup/beside-placement.hook';
import { useOutsidePress } from '#ui/lib/popup/outside-press.hook';
import { PopupLayer } from '#ui/lib/popup/popup-layer.component';
import { PopupNest, useNestedPopups } from '#ui/lib/popup/use-nested-popups.hook';
import type { AnchorAlign, AnchorSide } from '#ui/lib/popup/place-beside';
import { useTDefault } from '#ui/services/i18n';

const PAD = 16;
const MAX_WIDTH = 320;
const UNPLACED = { left: 0, top: 0, opacity: 0, pointerEvents: 'none' } as const;

type BesidePopupBox = Omit<
  BoxProps,
  'ref' | 'style' | 'children' | 'onLayout' | 'nativeID' | 'align' | 'w' | 'maxW'
>;

/** What `<BesidePopup>` takes: where it goes, and the props of the box it draws. */
export interface BesidePopupProps extends BesidePopupBox {
  anchor: RefObject<unknown>;
  box: RefObject<View | null>;
  side: AnchorSide;
  align: AnchorAlign;
  /** Names the box, which is how a press is told inside it from outside it. */
  nativeID: string;
  width?: number;
  /** The space round what the popup holds and between its children, defaulting to 16. */
  pad?: number;
  /** A press outside the popup and its trigger. Absent, every press is the page's. */
  onOutside?: () => void;
  children: ReactNode;
}

interface OutsideBackdropProps extends Pick<BesidePopupProps, 'anchor' | 'nativeID'> {
  nested: RefObject<ReadonlySet<string>>;
  onOutside: () => void;
}

function OutsideBackdrop({ anchor, nativeID, nested, onOutside }: Readonly<OutsideBackdropProps>) {
  const t = useTDefault();
  const passing = useOutsidePress({ within: anchor, listId: nativeID, nested, onOutside });
  if (passing) {
    return null;
  }
  return (
    <Pressable
      accessibilityLabel={t('common.close')}
      tabIndex={-1}
      onPress={onOutside}
      style={PANEL_BACKDROP}
    />
  );
}

/**
 * The box a popover or a hover card floats in, beside its trigger, above the
 * page. It draws nothing until both have been measured, then sits where
 * `side` and `align` put it, kept inside the viewport.
 */
export function BesidePopup({ pad = PAD, ...props }: Readonly<BesidePopupProps>) {
  const { anchor, box, side, align, nativeID, width, onOutside, children, ...rest } = props;
  const { point, onLayout } = useBesidePlacement(anchor, box, { side, align });
  const popups = useNestedPopups(nativeID);
  const outside = onOutside ? { anchor, nativeID, nested: popups.ids, onOutside } : null;
  return (
    <PopupLayer onClose={onOutside}>
      {outside ? <OutsideBackdrop {...outside} /> : null}
      <Box
        {...rest}
        ref={box}
        nativeID={nativeID}
        onLayout={onLayout}
        w={width}
        maxW={width ?? MAX_WIDTH}
        p={pad}
        gap={pad}
        radius="xl"
        border="borderStrong"
        bg="surface2"
        style={[PANEL_SHELL, point ?? UNPLACED]}
      >
        <PopupNest value={popups.nest}>{children}</PopupNest>
      </Box>
    </PopupLayer>
  );
}
