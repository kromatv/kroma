import { useT } from '@kromatv/ui';
import { Box, classes, Divider, IconButton, Row, styles, Text, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { MODAL_SCRIM } from '#web/shared/ui';

const sDefinition = styles({
  layer: {
    position: 'fixed',
    inset: 0,
    zIndex: 61,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    p: 16,
    pointerEvents: 'none',
  },
  body: { display: 'flex', flexDirection: 'column', overflowY: 'auto', py: 16, px: 24 },
  panel: { pointerEvents: 'auto' },
});

interface SheetProps {
  onClose: () => void;
  children: ReactNode;
}

function Panel({ onClose, children }: Readonly<SheetProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Box
      role="region"
      w="100%"
      maxW={448}
      maxH="88%"
      overflow="hidden"
      radius="xl"
      border="white/10"
      bg="bg"
      style={s.panel}
    >
      <Row between gap={16} px={24} py={16}>
        <Text variant="title">{t('nav.settings')}</Text>
        <IconButton control="sm" icon="x" label={t('common.close')} onPress={onClose} />
      </Row>
      <Divider />
      <div className={classes(s.body)}>{children}</div>
    </Box>
  );
}

/** A panel over the page, closed from its cross or by pressing the page behind
 * it. */
export function SettingsSheet({ onClose, children }: Readonly<SheetProps>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <>
      <button
        type="button"
        aria-label={t('common.close')}
        tabIndex={-1}
        onClick={onClose}
        className={classes(MODAL_SCRIM)}
      />
      <div className={classes(s.layer)}>
        <Panel onClose={onClose}>{children}</Panel>
      </div>
    </>
  );
}
