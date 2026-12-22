import { useT } from '@kromatv/ui';
import {
  Badge,
  Box,
  fontSizes as textSizes,
  qualityTone,
  styles,
  Text,
  useStyles,
} from '@kromatv/ui/kit';
import { entryBadge, entryLine } from '#tv/features/catalog/browse/entry-line';
import type { CatalogEntry } from '#tv/features/catalog/home/ambient-backdrop.component';
import { UNDER_TOP_NAV } from '#tv/features/catalog/screen-style';

const HEADER_HEIGHT = UNDER_TOP_NAV + 112;

interface BrowseHeaderProps {
  label: string;
  count: number | null;
  focused: CatalogEntry | null;
}

/** The name of a browse section, how many titles it shows, and the title the
 * focus is on. Its height is fixed, so the grid under it never moves as that
 * title changes, and it sits over the ring of the grid's first line. */
export function BrowseHeader({ label, count, focused }: Readonly<BrowseHeaderProps>) {
  return (
    <Box h={HEADER_HEIGHT} shrink={0} px={64} pt={UNDER_TOP_NAV} z={1}>
      <Text variant="overlineTv" color="accentText">
        {label}
        {count === null ? null : <Text variant="overlineTv" color="textDim">{` · ${count}`}</Text>}
      </Text>
      {focused ? <FocusEcho entry={focused} /> : null}
    </Box>
  );
}

function FocusEcho({ entry }: Readonly<{ entry: CatalogEntry }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const { title, metadata } = entry.item;
  const badge = entryBadge(entry);
  return (
    <Box mt={8} gap={6}>
      <Text variant="hero" style={s.title} lines={1}>
        {title}
      </Text>
      <Box row align="center" gap={10}>
        {metadata?.rating ? (
          <Text variant="strongTv" color="accentText">
            {`${metadata.rating.toFixed(1)}★`}
          </Text>
        ) : null}
        <Text variant="labelTv" color="textMuted">
          {entryLine(t, entry)}
        </Text>
        {badge ? <Badge tone={qualityTone(badge)}>{badge}</Badge> : null}
      </Box>
    </Box>
  );
}

const sDefinition = styles({
  title: {
    maxW: 960,
    fontSize: textSizes.browseTitle,
    lineHeight: 48,
    fontWeight: '700',
    letterSpacing: -0.92,
  },
});
