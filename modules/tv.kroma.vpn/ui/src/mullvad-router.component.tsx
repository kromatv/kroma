import { useT } from '@kromatv/module-sdk';
import { Box, Button, Row } from '@kromatv/ui/kit';
import { useVpnApi } from './api.hook';
import { MetaLine } from './meta-line.component';
import { routerRefusalText } from './mullvad-refusal';
import type { MullvadPlaceBody } from './schemas';
import { useVpnAction } from './use-vpn-action.hook';

/** Keep the picked place beside the default tunnel, on the same Mullvad
 *  device, so a network rule can send calls through it. */
export function MullvadRouterButton({
  place,
  onRouted,
}: Readonly<{ place: MullvadPlaceBody; onRouted: () => void }>) {
  const t = useT();
  const vpn = useVpnApi();
  const { busy, error, act } = useVpnAction(onRouted, (cause) => routerRefusalText(cause, t));
  return (
    <Box gap={6}>
      <Row>
        <Button
          variant="glass"
          label={t('vpn.mullvadAddToRouter')}
          onPress={() => void act(() => vpn.mullvadAddToRouter(place))}
          loading={busy}
          disabled={place.country === '' || busy}
        />
      </Row>
      <MetaLine text={t('vpn.mullvadRouterHint')} />
      <MetaLine color="dangerHover" text={error} />
    </Box>
  );
}
