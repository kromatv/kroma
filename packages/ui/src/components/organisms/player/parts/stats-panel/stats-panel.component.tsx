import { ScrollView } from 'react-native';
import { Box } from '#ui/components/atoms/box';
import { Ground } from '#ui/components/atoms/ground';
import { IconButton } from '#ui/components/atoms/icon-button';
import { Text } from '#ui/components/atoms/text';
import { useChromeText } from '#ui/components/organisms/player/hooks/use-chrome-text.hook';
import type { PlayerController, PlayerMeter } from '#ui/components/organisms/player/types';
import { styles } from '#ui/core';
import { useStyles } from '#ui/core/styles';
import { useT } from '#ui/services/i18n';
import { useLiveStats } from './live-stats.hook';
import { StatsChart } from './stats-chart.component';
import { chartBand, PANEL_PAD, PANEL_WIDTH } from './stats-layout';
import { statGroups, summaryPairs } from './stats-rows';
import { chartGroups, type SampleHistory } from './stats-series';
import { StatsGroups, StatsSummary } from './stats-text.component';

const sDefinition = styles({
  title: {
    font: 'ui',
    fontWeight: '700',
    letterSpacing: 1.76,
    textTransform: 'uppercase',
  },
  body: { gap: 16 },
  chartCell: { flexBasis: 0, minW: 0 },
});

interface StatsPanelProps {
  controller: Pick<PlayerController, 'getStats'>;
  onClose: () => void;
  top?: number;
  start?: number;
  width?: number;
  maxHeight?: number;
}

/**
 * Discreet top-left "stats for nerds" overlay: what the stream actually is,
 * versus what was asked for. Read-only, so it carries no D-pad focus beyond the
 * close X.
 */
export function StatsPanel(props: Readonly<StatsPanelProps>) {
  const { controller, onClose, top = 100, start = 34, width = PANEL_WIDTH, maxHeight } = props;
  const s = useStyles(sDefinition);
  const t = useT();
  const { stats, history } = useLiveStats(controller);
  const meters = stats.meters ?? [];
  // A charted value must not ALSO be a text row. Matched on the localized label,
  // so a surface reporting no meters keeps every row it always had.
  const charted = new Set(meters.map((meter) => meter.label));

  return (
    <Ground tone="dark" style={{ position: 'absolute', top, start, zIndex: 20 }}>
      <Box
        w={width}
        maxH={maxHeight}
        radius="xl"
        borderWidth={1}
        border="white/10"
        bg="bg/94"
        px={PANEL_PAD}
        py={18}
        gap={16}
      >
        <PanelHead onClose={onClose} />
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={s.body}>
          <StatsSummary headline={stats.mode} pairs={summaryPairs(stats, t, charted)} />
          <Charts meters={meters} history={history} panelWidth={width} />
          <StatsGroups groups={statGroups(stats, charted)} />
        </ScrollView>
      </Box>
    </Ground>
  );
}

function PanelHead({ onClose }: Readonly<{ onClose: () => void }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const sized = useChromeText();
  return (
    <Box row align="center" between gap={24}>
      <Text style={[s.title, sized('cardEyebrow')]} color="text/50">
        {t('stats.title')}
      </Text>
      {/* Pointer-only: `focused={false}` keeps this out of the focus navigator. */}
      <IconButton
        variant="ghost"
        diameter={24}
        icon="x"
        glyph={15}
        focused={false}
        hitSlop={6}
        onPress={onClose}
        label={t('common.close')}
      />
    </Box>
  );
}

interface ChartsProps {
  meters: readonly PlayerMeter[];
  history: SampleHistory;
  panelWidth: number;
}

function Charts({ meters, history, panelWidth }: Readonly<ChartsProps>) {
  const s = useStyles(sDefinition);
  const groups = chartGroups(meters);
  if (groups.length === 0) {
    return null;
  }
  const { stacked, gap, chart } = chartBand(groups.length, panelWidth);
  return (
    <Box row={!stacked} gap={gap} align="stretch">
      {groups.map((group) => (
        <Box key={group.id} grow={1} shrink={1} style={stacked ? null : s.chartCell}>
          <StatsChart meters={group.meters} history={history} width={chart} slot={group.slot} />
        </Box>
      ))}
    </Box>
  );
}
