import type { RequestStatus } from '@kromatv/client/requests';
import { useT } from '@kromatv/ui';
import {
  backdropBlur,
  ProgressRing,
  Row,
  sharedStyle,
  styles,
  Text,
  useLoop,
  useReducedMotion,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { Animated } from 'react-native';
import { requestStatusMeta } from '#admin/features/requests/request-status';

const PULSE_MS = 2000;

type ChipVariant = 'card' | 'row' | 'hero';

const SHAPE = {
  card: { dot: 'cardDot', ring: 11, thickness: 2, gap: 4, px: 8, py: 3, text: 'overline' },
  row: { dot: 'rowDot', ring: 13, thickness: 2.5, gap: 6, px: 11, py: 5, text: 'meta' },
  hero: { dot: 'heroDot', ring: 16, thickness: 2.5, gap: 8, px: 16, py: 8, text: 'label' },
} as const;

const sDefinition = styles({
  cardDot: { w: 4, h: 4, shrink: 0, radius: 'circle' },
  rowDot: { w: 6, h: 6, shrink: 0, radius: 'circle' },
  heroDot: { w: 8, h: 8, shrink: 0, radius: 'circle' },
  bold: { fontWeight: '700' },
  tabular: { fontVariant: ['tabular-nums'] },
  frost: backdropBlur(6),
});

interface PartProps {
  status: RequestStatus;
  share: number | null;
  variant: ChipVariant;
}

const percentOf = (share: number) => `${Math.round(share * 100)}%`;

function Lead({ status, share, variant }: Readonly<PartProps>) {
  const scope = useStyleScope();
  const s = useStyles(sDefinition);
  const reduced = useReducedMotion();
  const meta = requestStatusMeta(status);
  const shape = SHAPE[variant];
  const pulse = useLoop('pulse', PULSE_MS, meta.pulse === true && !reduced);
  if (share !== null) {
    return (
      <ProgressRing
        value={share}
        size={shape.ring}
        thickness={shape.thickness}
        fill="accent"
        track="text/28"
      />
    );
  }
  const ink = sharedStyle(`chip:ink:${meta.dot}`, { backgroundColor: meta.dot }, scope);
  return <Animated.View style={[s[shape.dot], ink, pulse]} />;
}

function CardChip({ status, share }: Readonly<Omit<PartProps, 'variant'>>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const meta = requestStatusMeta(status);
  const shape = SHAPE.card;
  return (
    <Row
      self="flex-start"
      gap={shape.gap}
      px={shape.px}
      py={shape.py}
      radius="pill"
      bg="bg/72"
      style={s.frost}
    >
      <Lead status={status} share={share} variant="card" />
      <Text variant={shape.text} color={meta.color}>
        {share === null ? t(meta.labelKey) : percentOf(share)}
      </Text>
    </Row>
  );
}

function PillChip({ status, share, variant }: Readonly<PartProps>) {
  const scope = useStyleScope();
  const s = useStyles(sDefinition);
  const t = useT();
  const meta = requestStatusMeta(status);
  const shape = SHAPE[variant];
  const fill = sharedStyle(`chip:ink:${meta.bg}`, { backgroundColor: meta.bg }, scope);
  return (
    <Row self="flex-start" gap={shape.gap} px={shape.px} py={shape.py} radius="pill" style={fill}>
      <Lead status={status} share={share} variant={variant} />
      <Text variant={shape.text} color={meta.color} style={s.bold}>
        {t(meta.labelKey)}
      </Text>
      {share === null ? null : (
        <Text variant={shape.text} color={meta.color} style={[s.bold, s.tabular]}>
          {percentOf(share)}
        </Text>
      )}
    </Row>
  );
}

/** A request's state: a dot that breathes while work goes on, a ring while it downloads. */
export function RequestStatusChip({
  status,
  progress,
  variant = 'row',
}: Readonly<{ status: RequestStatus; progress?: number | null; variant?: ChipVariant }>) {
  useThemeVersion();
  const share = status === 'downloading' && progress != null ? progress : null;
  if (variant === 'card') {
    return <CardChip status={status} share={share} />;
  }
  return <PillChip status={status} share={share} variant={variant} />;
}
