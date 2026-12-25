import { NearbyTvs } from '@kromatv/app';
import {
  Box,
  radius as cornerRadius,
  Icon,
  SegmentGroup,
  styles,
  Text,
  typeSpec as textRoles,
} from '@kromatv/ui/kit';
import { useState } from 'react';
import { ScanCode } from '#mobile/components/connect/scan-code.component';
import { PageHeader } from '#mobile/components/page-header.component';
import { Screen } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';
import { spacing, type } from '#mobile/lib/theme';

const MODES = ['network', 'scan'] as const;
type ConnectMode = (typeof MODES)[number];

export default function ConnectDevice() {
  const t = useT();
  const [mode, setMode] = useState<ConnectMode>(MODES[0]);
  const [done, setDone] = useState(false);

  if (done) {
    return (
      <Screen padded={false}>
        <PageHeader title={t('connect.title')} />
        <Box style={s.done}>
          <Box style={s.doneBadge}>
            <Icon name="check" size={34} thickness={2.4} color="accentInk" />
          </Box>
          <Text style={s.doneTitle}>{t('connect.connected')}</Text>
          <Text style={s.modeDesc}>{t('connect.willConnectSoon')}</Text>
        </Box>
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <PageHeader title={t('connect.title')} />
      <Box style={s.body}>
        <SegmentGroup.Root value={mode} onValueChange={setMode} label={t('connect.title')} stretch>
          {MODES.map((m) => (
            <SegmentGroup.Item key={m} value={m}>
              <SegmentGroup.Label>{t(`connect.mode.${m}`)}</SegmentGroup.Label>
            </SegmentGroup.Item>
          ))}
        </SegmentGroup.Root>

        <Text style={s.modeDesc}>
          {mode === 'network' ? t('handoff.nearbySub') : t('connect.scanOrType')}
        </Text>

        {mode === 'network' ? <NearbyTvs /> : <ScanCode onConnected={() => setDone(true)} />}
      </Box>
    </Screen>
  );
}

const s = styles({
  body: { flex: true, px: spacing.md, gap: spacing.md },
  done: { flex: true, center: true, gap: spacing.md, px: spacing.lg },
  doneTitle: { ...type.title, fontSize: textRoles.title.size, textAlign: 'center' },
  doneBadge: { center: true, w: 72, h: 72, bg: 'accent', radius: cornerRadius.device },
  modeDesc: { ...type.caption, color: 'textDim', textAlign: 'center', mt: 2, mb: spacing.sm },
});
