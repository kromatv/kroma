import { styles, useStyles } from '@kromatv/ui/kit';

// The device picker, as the app's chrome shows it: a sheet, sized to its
// content: a household has a handful of TVs, not a hundred languages.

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
  const s = useStyles(sDefinition);
  const t = useT();

  return (
    <SheetModal
      ref={ref}
      title={t('cast.title')}
      // The list can become a code prompt, and this sheet sits exactly where
      // the keyboard comes up. `interactive`, not `extend`: the field is at
      // the bottom of the content, so the sheet has to RIDE above the
      // keyboard rather than grow into it. `restore` puts it back down
      // afterwards instead of leaving it floating over the backdrop.
      keyboard="interactive"
    >
      <SheetBody style={s.body}>
        {/* Passed through rather than re-defaulted: the list owns what its own
            props mean, and a second default here can only drift from it. */}
        <CastDeviceList {...props} />
      </SheetBody>
    </SheetModal>
  );
}

const sDefinition = styles({
  body: { gap: 2 },
});
