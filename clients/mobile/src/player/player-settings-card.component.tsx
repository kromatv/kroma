import { Box, Icon, type IconName, styles, Text, useStyles } from '@kromatv/ui/kit';
import { Pressable, StyleSheet } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { radius, spacing, type } from '#mobile/lib/theme';
import { OutsideRoom } from './room/room-chrome.component';
import type { SheetView } from './track-sheet.component';

interface Control {
  icon: IconName;
  label: string;
  onPress: () => void;
}

function SelectionRow({ icon, label, value, onPress }: Readonly<Control & { value: string }>) {
  const s = useStyles(definition);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      onPress={onPress}
      style={({ pressed }) => [s.selection, pressed && s.pressed]}
    >
      <Box style={s.selectionIcon}>
        <Icon name={icon} size={22} color="textMuted" />
      </Box>
      <Box style={s.selectionText}>
        <Text style={s.selectionLabel}>{label}</Text>
        <Text lines={1} style={s.selectionValue}>
          {value}
        </Text>
      </Box>
      <Icon name="chevron-right" size={18} color="textDim" />
    </Pressable>
  );
}

function QuickControl({ icon, label, onPress }: Readonly<Control>) {
  const s = useStyles(definition);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [s.tool, pressed && s.pressed]}
    >
      <Icon name={icon} size={18} color="textMuted" />
      <Text lines={1} style={s.toolLabel}>
        {label}
      </Text>
    </Pressable>
  );
}

interface PlayerSettings {
  audio: string;
  subtitle: string;
  rate: number;
  onOpenSheet: (view: SheetView) => void;
  onPip: () => void;
}

function TrackRows({
  audio,
  subtitle,
  onOpenSheet,
}: Readonly<Pick<PlayerSettings, 'audio' | 'subtitle' | 'onOpenSheet'>>) {
  const s = useStyles(definition);
  const t = useT();
  return (
    <Box style={s.tracks}>
      <SelectionRow
        icon="wave-sine"
        label={t('player.audioTrack')}
        value={audio}
        onPress={() => onOpenSheet('audio')}
      />
      <Box style={s.divider} />
      <SelectionRow
        icon="badge-cc"
        label={t('player.subtitles')}
        value={subtitle}
        onPress={() => onOpenSheet('subtitles')}
      />
    </Box>
  );
}

/** The tracks being played and the speed, each opening its settings, and
 * picture in picture. */
export function PlayerSettingsCard({ rate, onPip, ...tracks }: Readonly<PlayerSettings>) {
  const s = useStyles(definition);
  const t = useT();
  return (
    <Box>
      <TrackRows {...tracks} />
      <Box style={s.tools}>
        <OutsideRoom>
          <QuickControl
            icon="gauge"
            label={`${t('player.speed')} · ${rate}×`}
            onPress={() => tracks.onOpenSheet('speed')}
          />
        </OutsideRoom>
        <QuickControl icon="picture-in-picture" label={t('player.pip')} onPress={onPip} />
      </Box>
    </Box>
  );
}

const definition = styles({
  tracks: { bg: 'surface1', radius: radius.lg, overflow: 'hidden' },
  selection: { row: true, align: 'center', gap: spacing.sm + spacing.xs, p: spacing.md },
  selectionIcon: { w: spacing.lg, align: 'center' },
  selectionText: { flex: true, minW: 0, gap: spacing.xs },
  selectionLabel: { ...type.small },
  selectionValue: { ...type.body, fontWeight: '600' },
  divider: {
    h: StyleSheet.hairlineWidth,
    bg: 'border',
    ms: spacing.md + spacing.lg + spacing.sm + spacing.xs,
    me: spacing.md,
  },
  tools: { row: true, mt: spacing.sm, gap: spacing.sm },
  tool: {
    flex: true,
    minW: 0,
    row: true,
    align: 'center',
    justify: 'center',
    gap: spacing.sm,
    minH: 44,
    radius: radius.md,
  },
  toolLabel: { ...type.caption, shrink: 1 },
  pressed: { bg: 'surface2' },
});
