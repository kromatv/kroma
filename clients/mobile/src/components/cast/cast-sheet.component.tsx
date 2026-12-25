import { styles } from '@kromatv/ui/kit';

import type { Ref } from 'react';
import {
  CastDeviceList,
  type CastDeviceListProps,
} from '#mobile/components/cast/cast-device-list.component';
import { SheetBody, type SheetHandle, SheetModal } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';

export function CastSheet({
  ref,
  ...props
}: Readonly<CastDeviceListProps & { ref?: Ref<SheetHandle> }>) {
  const t = useT();

  return (
    <SheetModal
      ref={ref}
      title={t('cast.title')}
      // `interactive` rides above the keyboard, for the code field at the bottom of the sheet;
      // `extend` would grow into it.
      keyboard="interactive"
    >
      <SheetBody style={s.body}>
        <CastDeviceList {...props} />
      </SheetBody>
    </SheetModal>
  );
}

const s = styles({
  body: { gap: 2 },
});
