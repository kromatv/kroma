import type { RequestStatus } from '@kromatv/client/requests';
import { useT } from '@kromatv/ui';
import {
  ProgressRing,
  Row,
  sharedStyle,
  styles,
  Text,
  useLoop,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { Animated } from 'react-native';
import { requestStatusMeta } from '#admin/features/requests/request-status';

const PULSE_MS = 2000;

const sDefinition = styles({
  dot: { w: 6, h: 6, shrink: 0, radius: 'circle' },
  bold: { fontWeight: '700' },
  tabular: { fontVariant: ['tabular-nums'] },
});

interface ChipProps {
  status: RequestStatus;
  progress?: number | null;
}

function Lead({ status, progress }: Readonly<ChipProps>) {
  const scope = useStyleScope();
  const s = useStyles(sDefinition);
  const meta = requestStatusMeta(status);
  const pulse = useLoop('pulse', PULSE_MS, meta.pulse === true);
  if (status === 'downloading' && progress != null) {
    return <ProgressRing value={progress} size={13} thickness={2} fill="accent" />;
  }
  const ink = sharedStyle(`chip:ink:${meta.dot}`, { backgroundColor: meta.dot }, scope);
  return <Animated.View style={[s.dot, ink, pulse]} />;
}

/** Where a request stands, as the console's tables and cards show it: a dot
 *  that breathes while work is under way, or a ring while it downloads. */
export function RequestStatusChip({ status, progress }: Readonly<ChipProps>) {
  const scope = useStyleScope();
  useThemeVersion();
  const s = useStyles(sDefinition);
  const t = useT();
  const meta = requestStatusMeta(status);
  const fill = sharedStyle(`chip:ink:${meta.bg}`, { backgroundColor: meta.bg }, scope);
  const share = status === 'downloading' && progress != null ? Math.round(progress * 100) : null;
  return (
    <Row self="flex-start" gap={6} px={11} py={5} radius="pill" style={fill}>
      <Lead status={status} progress={progress} />
      <Text variant="meta" color={meta.color} style={s.bold}>
        {t(meta.labelKey)}
      </Text>
      {share === null ? null : (
        <Text variant="meta" color={meta.color} style={[s.bold, s.tabular]}>
          {`${share}%`}
        </Text>
      )}
    </Row>
  );
}
