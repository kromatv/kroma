import { Box, IconButton, styles } from '@kromatv/ui/kit';
import { createContext, use } from 'react';
import { useT } from '#mobile/lib/i18n';

/** Closes the sheet or the player's panel around it. Its frame gives it. */
export const SheetCloseContext = createContext<(() => void) | null>(null);

/** The way out at the end of a sheet's title, for who does not swipe it down. */
export function SheetClose() {
  const t = useT();
  const close = use(SheetCloseContext);
  if (!close) {
    return null;
  }
  return (
    <Box style={s.close}>
      <IconButton
        icon="x"
        variant="ghost"
        diameter={40}
        glyph={20}
        label={t('common.close')}
        onPress={close}
      />
    </Box>
  );
}

const s = styles({ close: { my: -8, me: -10 } });
