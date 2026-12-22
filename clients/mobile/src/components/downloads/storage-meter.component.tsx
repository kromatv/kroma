import { useFormat } from '@kromatv/ui';
import {
  Box,
  type ColorValue,
  radius as cornerRadius,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import * as FileSystem from 'expo-file-system/legacy';
import { useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { spacing, type } from '#mobile/lib/theme';

const SHORTEST_VISIBLE_BAR = 6;

const useDisk = () =>
  useQuery({
    queryKey: ['deviceStorage'],
    queryFn: async () => ({
      free: await FileSystem.getFreeDiskStorageAsync(),
      total: await FileSystem.getTotalDiskCapacityAsync(),
    }),
    refetchInterval: 30_000,
  }).data;

/** How the phone's disk is shared between the downloads, everything else and
 *  what is free. Draws nothing until the phone has said how large it is. */
export function StorageMeter() {
  const s = useStyles(sDefinition);
  const t = useT();
  const { bytes } = useFormat();
  const { totalBytes: app } = useDownloads();
  const { free, total } = useDisk() ?? { free: 0, total: 0 };
  if (total <= 0) {
    return null;
  }
  const other = Math.max(0, total - free - app);
  const appBar = { flex: app / total, minWidth: SHORTEST_VISIBLE_BAR };

  return (
    <Box style={s.meter}>
      <Box style={s.track}>
        <Box style={[s.other, { flex: other / total }]} />
        {app > 0 ? <Box style={[s.app, appBar]} /> : null}
        <Box style={{ flex: free / total }} />
      </Box>
      <Box style={s.legend}>
        {app > 0 ? <Entry tint="accent" label={`KROMA · ${bytes(app)}`} /> : null}
        <Entry tint="borderStrong" label={`${t('offline.storageOther')} · ${bytes(other)}`} />
        <Entry label={`${t('offline.storageFree')} · ${bytes(free)}`} />
      </Box>
    </Box>
  );
}

function Entry({ tint, label }: Readonly<{ tint?: ColorValue; label: string }>) {
  const s = useStyles(sDefinition);

  return (
    <Box style={s.entry}>
      <Box bg={tint} style={[s.dot, !tint && s.dotOutlined]} />
      <Text style={s.entryLabel}>{label}</Text>
    </Box>
  );
}

const sDefinition = styles({
  meter: { gap: 10, px: 8, mt: spacing.lg },
  track: {
    row: true,
    gap: 2,
    h: 8,
    bg: 'surface2',
    radius: cornerRadius.pill,
    overflow: 'hidden',
  },
  other: { bg: 'borderStrong', radius: cornerRadius.pill },
  app: { bg: 'accent', radius: cornerRadius.pill },
  legend: { row: true, wrap: true, justify: 'center', columnGap: spacing.md, rowGap: 6 },
  entry: { row: true, align: 'center', gap: 6 },
  dot: { w: 8, h: 8, radius: cornerRadius.compact },
  dotOutlined: { border: 'borderStrong', borderWidth: 1.5 },
  entryLabel: { ...type.small, color: 'textMuted' },
});
