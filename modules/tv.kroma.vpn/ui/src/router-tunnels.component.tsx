import { useT } from '@kromatv/module-sdk';
import { Box, ChoiceList, Text } from '@kromatv/ui/kit';
import { useVpnApi } from './api.hook';
import { MetaLine } from './meta-line.component';
import type { SavedConfig } from './schemas';
import { useVpnAction } from './use-vpn-action.hook';

/** The kept configs a network rule can send calls through by name, each on a
 *  tunnel of its own. Shown once one of them is not the default. */
export function RouterTunnels({
  saved,
  slots,
  onChanged,
}: Readonly<{ saved: readonly SavedConfig[]; slots: number; onChanged: () => void }>) {
  const t = useT();
  const vpn = useVpnApi();
  const { busy, error, act } = useVpnAction(onChanged);
  if (saved.every((one) => one.active)) {
    return null;
  }
  const full = saved.filter((one) => one.routable).length >= slots;
  const flip = (one: SavedConfig) => void act(() => vpn.flipRoutable(one));
  return (
    <Box gap={8} mt={16}>
      <Box gap={2}>
        <Text variant="label">{t('vpn.routerTitle')}</Text>
        <MetaLine text={t('vpn.routerHint')} />
      </Box>
      <Choices saved={saved} onFlip={flip} isHeld={(one) => busy || (full && !one.routable)} />
      {saved.some((one) => one.provider?.kind === 'proton') ? (
        <MetaLine text={t('vpn.routerProtonLimit')} />
      ) : null}
      {full ? <MetaLine text={t('vpn.routerFull', { count: slots })} /> : null}
      <MetaLine color="dangerHover" text={error} />
    </Box>
  );
}

function Choices({
  saved,
  onFlip,
  isHeld,
}: Readonly<{
  saved: readonly SavedConfig[];
  onFlip: (one: SavedConfig) => void;
  isHeld: (one: SavedConfig) => boolean;
}>) {
  const t = useT();
  return (
    <ChoiceList.Root
      mode="multiple"
      label={t('vpn.routerTitle')}
      value={saved.filter((one) => one.routable).map((one) => one.id)}
      onValueChange={(next) =>
        saved.filter((one) => next.includes(one.id) !== one.routable).forEach(onFlip)
      }
    >
      {saved.map((one) => (
        <ChoiceList.Item key={one.id} value={one.id} disabled={isHeld(one)}>
          <ChoiceList.Label>{one.label}</ChoiceList.Label>
          {one.active ? <ChoiceList.Hint>{t('vpn.routerDefault')}</ChoiceList.Hint> : null}
        </ChoiceList.Item>
      ))}
    </ChoiceList.Root>
  );
}
