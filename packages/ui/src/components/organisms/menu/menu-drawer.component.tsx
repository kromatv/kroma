import { useEffect, useEffectEvent } from 'react';
import { Box, Row } from '#ui/components/atoms/box';
import { Text } from '#ui/components/atoms/text';
import { BackButton } from '#ui/components/molecules/back-button';
import { Drawer } from '#ui/components/organisms/drawer';
import { styles } from '#ui/core';
import type { SlidingSheetProps } from '#ui/lib/surface/sliding-sheet';
import { useTDefault } from '#ui/services/i18n';

function Head({ title, header, onBack }: Readonly<Partial<SlidingSheetProps>>) {
  const t = useTDefault();
  return (
    <Row gap={12}>
      {onBack ? <BackButton variant="ghost" label={t('common.back')} onPress={onBack} /> : null}
      <Box flex>
        {header ?? (
          <Text variant="h2" accessibilityRole="header">
            {title}
          </Text>
        )}
      </Box>
      <Drawer.Close />
    </Row>
  );
}

/** The kit's own sheet for a held menu, where the app brings none. */
export function MenuDrawer({ children, onGone, ...sheet }: Readonly<SlidingSheetProps>) {
  const { open, title, onClose, header, onBack } = sheet;
  const gone = useEffectEvent(onGone);
  useEffect(() => {
    if (!open) {
      gone();
    }
  }, [open]);
  return (
    <Drawer.Root open={open} title={title} onClose={onClose} side="bottom" panelStyle={s.sheet}>
      {header || onBack ? (
        <Drawer.Header>
          <Head {...sheet} />
        </Drawer.Header>
      ) : null}
      <Drawer.Panel>{children}</Drawer.Panel>
    </Drawer.Root>
  );
}

const s = styles({
  sheet: { bg: 'surface2', radius: 'xl', borderBottomStartRadius: 0, borderBottomEndRadius: 0 },
});
