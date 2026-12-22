import { useT } from '@kromatv/module-sdk';
import { Box, Select } from '@kromatv/ui/kit';
import { useVpnApi } from './api.hook';
import { MetaLine } from './meta-line.component';
import type { SavedConfig } from './schemas';
import { useVpnAction } from './use-vpn-action.hook';

/** The configs kept on the server, one click from being the tunnel's. Shown
 * once there are two to choose between. */
export function SavedSwitcher({
  saved,
  onSwitched,
}: Readonly<{ saved: readonly SavedConfig[]; onSwitched: () => void }>) {
  const t = useT();
  const vpn = useVpnApi();
  const { busy, error, act } = useVpnAction(onSwitched);
  if (saved.length < 2) {
    return null;
  }
  return (
    <Box gap={6} mt={12}>
      <Box maxW={360}>
        <Select.Root
          value={saved.find((one) => one.active)?.id ?? ''}
          onValueChange={(id) => void act(() => vpn.switchTo(id))}
          label={t('vpn.savedSwitch')}
          placeholder={t('vpn.savedSwitch')}
          disabled={busy}
        >
          <Select.Trigger block />
          {saved.map((one) => (
            <Select.Item key={one.id} value={one.id} label={one.label} />
          ))}
        </Select.Root>
      </Box>
      <MetaLine color="dangerHover" text={error} />
    </Box>
  );
}
