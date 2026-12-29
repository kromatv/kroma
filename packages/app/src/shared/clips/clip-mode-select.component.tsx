import { CLIP_MODE_LABEL, CLIP_MODES, usePreviewClips, useT } from '@kromatv/ui';
import { Select } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';

/** How preview clips play for this profile, opened by the trigger it is given. */
export function ClipModeSelect({ children }: Readonly<{ children: ReactNode }>) {
  const t = useT();
  const { mode, choose } = usePreviewClips();
  const pick = (value: string) => CLIP_MODES.filter((one) => one === value).forEach(choose);
  return (
    <Select.Root label={t('settings.previewClips')} value={mode} onValueChange={pick}>
      {children}
      {CLIP_MODES.map((one) => (
        <Select.Item key={one} value={one} label={t(CLIP_MODE_LABEL[one])} />
      ))}
    </Select.Root>
  );
}
