import { useFormat } from '@kromatv/ui';
import { Box, type ColorValue, radius as cornerRadius, styles, Text } from '@kromatv/ui/kit';
import { useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { type } from '#mobile/lib/theme';
import type { Disk } from './disk.hook';

const SHORTEST_VISIBLE_BAR = 6;

/** How the phone's disk is shared between the downloads, everything else and
 *  what is free. */
export function StorageMeter({ disk }: Readonly<{ disk: Disk }>) {
  const t = useT();
  const { bytes } = useFormat();
  const { totalBytes: app } = useDownloads();
  const { free, total } = disk;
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
  return (
    <Box style={s.entry}>
      <Box bg={tint} style={[s.dot, !tint && s.dotOutlined]} />
      <Text style={s.entryLabel}>{label}</Text>
    </Box>
  );
}

const s = styles({
  meter: { gap: 10, px: 22, pt: 16, pb: 14 },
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
  legend: { row: true, wrap: true, columnGap: 12, rowGap: 6 },
  entry: { row: true, align: 'center', gap: 6 },
  dot: { w: 8, h: 8, radius: cornerRadius.compact },
  dotOutlined: { border: 'borderStrong', borderWidth: 1.5 },
  entryLabel: { ...type.small },
});
