import { useEffect, useEffectEvent } from 'react';
import { Box, Row } from '#ui/components/atoms/box';
import { Drawer } from '#ui/components/organisms/drawer';
import { styles } from '#ui/core';
import type { SlidingSheetProps } from '#ui/lib/surface/sliding-sheet';

/** The kit's own sheet for a held menu, where the app brings none. */
export function MenuDrawer({ header, onGone, children, ...drawer }: Readonly<SlidingSheetProps>) {
  const { open } = drawer;
  const gone = useEffectEvent(onGone);
  useEffect(() => {
    if (!open) {
      gone();
    }
  }, [open]);
  return (
    <Drawer.Root {...drawer} side="bottom" panelStyle={s.sheet}>
      {header ? (
        <Drawer.Header>
          <Row between gap={12}>
            <Box flex>{header}</Box>
            <Drawer.Close />
          </Row>
        </Drawer.Header>
      ) : null}
      <Drawer.Panel>{children}</Drawer.Panel>
    </Drawer.Root>
  );
}

const s = styles({
  sheet: { bg: 'surface2', radius: 'xl', borderBottomStartRadius: 0, borderBottomEndRadius: 0 },
});
