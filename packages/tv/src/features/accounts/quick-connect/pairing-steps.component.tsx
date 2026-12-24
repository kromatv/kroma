import { useT } from '@kromatv/ui';
import {
  Box,
  radius as cornerRadius,
  SvgXml,
  styles,
  Text,
  typeSpec as textRoles,
  useStyles,
} from '@kromatv/ui/kit';
import type { PairingCode } from './use-pairing.hook';

/** The two ways to approve this television from another device, its QR or its
 * code, and that it is waiting for one. */
export function PairingSteps({ code, qr }: Readonly<PairingCode>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <>
      {qr ? (
        <Box w={280} h={280} center radius={cornerRadius.mobileHero} bg="white" p={20}>
          <SvgXml xml={qr} width="100%" height="100%" />
        </Box>
      ) : null}
      <Text variant="leadTv" mt={20} color="textDim">
        {t('connect.scanQrConnected')}
      </Text>
      <Text variant="leadTv" mt={24} textAlign="center" color="textMuted">
        {t('connect.orInAppPrefix')}
        <Text variant="strongTv">{t('nav.connectDevice')}</Text>
        {t('connect.orInAppSuffix')}
      </Text>
      <Text style={s.code} color="accentText">
        {code}
      </Text>
      <WaitingPill />
    </>
  );
}

function WaitingPill() {
  const t = useT();
  return (
    <Box
      row
      align="center"
      gap={10}
      mt={28}
      px={18}
      py={10}
      radius="pill"
      border="success/25"
      bg="success/10"
    >
      <Box w={9} h={9} radius="pill" bg="success" />
      <Text variant="labelTv" color="success">
        {t('connect.waitingApproval')}
      </Text>
    </Box>
  );
}

const sDefinition = styles({
  code: {
    fontSize: textRoles.codeTv.size,
    lineHeight: 96,
    fontWeight: '700',
    letterSpacing: 8,
    mt: 20,
    fontVariant: ['tabular-nums'],
  },
});
