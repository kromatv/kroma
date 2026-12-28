import { BackButton, Box, type SlidingSheetProps, styles } from '@kromatv/ui/kit';
import { useEffect, useEffectEvent, useRef } from 'react';
import { SheetBody, type SheetHandle, SheetModal, SheetTitle } from '#mobile/components/ui';
import { useSpokenClose } from '#mobile/components/ui/sheet-close.component';
import { useT } from '#mobile/lib/i18n';
import { spacing } from '#mobile/lib/theme';

function useRaised({ open, onGone }: Pick<SlidingSheetProps, 'open' | 'onGone'>) {
  const sheet = useRef<SheetHandle>(null);
  const gone = useEffectEvent(onGone);
  useEffect(() => {
    if (open) {
      sheet.current?.present();
    } else {
      sheet.current?.dismiss(gone);
    }
  }, [open]);
  return sheet;
}

function Head({ title, header, onBack }: Readonly<Partial<SlidingSheetProps>>) {
  const t = useT();
  const spokenClose = useSpokenClose();
  return (
    <Box style={s.head}>
      {onBack ? <BackButton variant="ghost" label={t('common.back')} onPress={onBack} /> : null}
      <Box flex>
        {header ? (
          <Box style={s.header} {...spokenClose}>
            {header}
          </Box>
        ) : (
          <SheetTitle>{title}</SheetTitle>
        )}
      </Box>
    </Box>
  );
}

/** The app's own sheet around a menu of the kit: the one its other sheets
 *  slide in, as tall as the menu. */
export function MenuSheet({
  children,
  open,
  onClose,
  onGone,
  ...head
}: Readonly<SlidingSheetProps>) {
  const sheet = useRaised({ open, onGone });
  return (
    <SheetModal ref={sheet} title={head.title} onDismiss={onClose}>
      <SheetBody style={s.body}>
        <Head {...head} />
        {children}
      </SheetBody>
    </SheetModal>
  );
}

const s = styles({
  body: { minH: 0 },
  head: { row: true, gap: spacing.sm },
  header: { px: spacing.xs, mb: spacing.md },
});
