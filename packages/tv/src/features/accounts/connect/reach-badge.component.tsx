import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Box, Icon, type IconName, Text } from '@kromatv/ui/kit';
import type { AddressReach } from './address-reach';

interface Face {
  icon: IconName;
  color: string;
  text: MessageKey;
}

// `insecure` is not a danger: a server without TLS on a home network is the
// normal case. `unreachable` is, because it keeps Connect from going on.
const FACES: Readonly<Record<AddressReach, Face>> = {
  unknown: { icon: 'help-circle', color: 'textDim', text: 'connect.schemeUnknown' },
  checking: { icon: 'radar', color: 'textDim', text: 'connect.schemeChecking' },
  unreachable: { icon: 'alert-circle', color: 'danger', text: 'connect.unreachable' },
  secure: { icon: 'lock', color: 'success', text: 'connect.schemeSecure' },
  insecure: { icon: 'lock-open', color: 'accent', text: 'connect.schemeInsecure' },
};

export function ReachBadge({ reach }: Readonly<{ reach: AddressReach }>) {
  const t = useT();
  const { icon, color, text } = FACES[reach];
  return (
    <Box row align="center" justify="center" gap={10} mb={16}>
      <Icon name={icon} size={24} color={color} />
      <Text variant="labelTv" color={color}>
        {t(text)}
      </Text>
    </Box>
  );
}
