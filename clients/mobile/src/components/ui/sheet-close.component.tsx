import { Box, IconButton, styles } from '@kromatv/ui/kit';
import { createContext, type ReactNode, use } from 'react';
import type { AccessibilityActionEvent } from 'react-native';
import { useT } from '#mobile/lib/i18n';

const CloseContext = createContext<(() => void) | null>(null);
const SlidesContext = createContext(false);

interface SheetWayOutProps {
  close: () => void;
  slides?: boolean;
  children: ReactNode;
}

/** Says, for the sheet or the player's panel it wraps, how it closes and
 *  whether a finger slides it away. */
export function SheetWayOut({ close, slides = false, children }: Readonly<SheetWayOutProps>) {
  return (
    <CloseContext value={close}>
      <SlidesContext value={slides}>{children}</SlidesContext>
    </CloseContext>
  );
}

/** The way out at the end of a title, in a frame that no finger slides away. */
export function SheetClose() {
  const t = useT();
  const close = use(CloseContext);
  const slides = use(SlidesContext);
  if (!close || slides) {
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

const CLOSE = 'close';

interface Chosen {
  nativeEvent: Pick<AccessibilityActionEvent['nativeEvent'], 'actionName'>;
}

/** Spread onto the title of a sheet that slides away: no button is drawn for it,
 *  so VoiceOver and TalkBack list Close among what its title does. */
export function useSpokenClose() {
  const t = useT();
  const close = use(CloseContext);
  const slides = use(SlidesContext);
  if (!close || !slides) {
    return {};
  }
  return {
    accessible: true,
    accessibilityRole: 'header',
    accessibilityActions: [{ name: CLOSE, label: t('common.close') }],
    onAccessibilityAction: ({ nativeEvent }: Chosen) => {
      if (nativeEvent.actionName === CLOSE) {
        close();
      }
    },
  } as const;
}

const s = styles({ close: { my: -8, me: -10 } });
