import { Box, type SlidingSheetProps, styles } from '@kromatv/ui/kit';
import { useEffect, useEffectEvent, useRef } from 'react';
import { SheetBody, type SheetHandle, SheetModal, SheetTitle } from '#mobile/components/ui';
import { spacing } from '#mobile/lib/theme';

function useSheet({
  open,
  onClose,
  onGone,
}: Pick<SlidingSheetProps, 'open' | 'onClose' | 'onGone'>) {
  const ref = useRef<SheetHandle>(null);
  const gone = useEffectEvent(onGone);
  useEffect(() => {
    if (open) {
      ref.current?.present();
    } else {
      ref.current?.dismiss(gone);
    }
  }, [open]);
  const onDismiss = () => {
    if (open) {
      onClose();
    }
  };
  return { ref, onDismiss };
}

/** The app's own sheet around a menu of the kit: the one its other sheets
 *  slide in, as tall as the menu. */
export function MenuSheet({ title, header, children, ...state }: Readonly<SlidingSheetProps>) {
  const sheet = useSheet(state);
  return (
    <SheetModal {...sheet} title={title}>
      <SheetBody style={s.body}>
        {header ? <Box style={s.header}>{header}</Box> : <SheetTitle>{title}</SheetTitle>}
        {children}
      </SheetBody>
    </SheetModal>
  );
}

const s = styles({ body: { minH: 0 }, header: { px: spacing.xs, mb: spacing.md } });
