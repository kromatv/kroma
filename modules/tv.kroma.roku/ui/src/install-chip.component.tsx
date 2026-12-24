import { useT } from '@kromatv/module-sdk';
import { Badge } from '@kromatv/ui/kit';
import type { Device, InstallStatus } from './api.gen';

const CHIPS = {
  none: { tone: 'neutral', label: 'roku.devMode' },
  installing: { tone: 'warning', label: 'roku.installing' },
  installed: { tone: 'success', label: 'roku.installed' },
  failed: { tone: 'danger', label: 'roku.failed' },
} as const satisfies Record<InstallStatus, object>;

export function InstallChip({ device }: Readonly<{ device: Device }>) {
  const t = useT();
  if (!device.developerEnabled) {
    return <Badge tone="warning">{t('roku.devModeOff')}</Badge>;
  }
  const { tone, label } = CHIPS[device.install.status];
  return <Badge tone={tone}>{t(label)}</Badge>;
}
