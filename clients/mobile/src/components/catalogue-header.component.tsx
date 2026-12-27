import { Box, styles, Text, fontSizes as textSizes } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGutters } from '#mobile/lib/layout';
import { spacing, type } from '#mobile/lib/theme';
import { ArtBackdrop } from './art-backdrop.component';
import { ArtFade } from './art-fade.component';
import { FadingRow } from './fading-row.component';

const ART_LEAD = 150;
const FADE_LEAD = 96;

export interface CatalogueHeaderProps {
  title: string;
  eyebrow: string;
  countText?: string;
  backdrop: string | null;
  children?: ReactNode;
  insetRight?: number;
}

function HeaderHeading({
  eyebrow,
  title,
  countText,
  insetRight = 0,
}: Readonly<Pick<CatalogueHeaderProps, 'eyebrow' | 'title' | 'countText' | 'insetRight'>>) {
  const gutters = useGutters();
  const strip = { paddingLeft: gutters.left, paddingRight: gutters.right + insetRight };

  return (
    <Box style={[s.heading, strip]}>
      <Text style={s.eyebrow}>{eyebrow}</Text>
      <Text accessibilityRole="header" style={s.title}>
        {title}
      </Text>
      {countText ? <Text style={s.count}>{countText}</Text> : null}
    </Box>
  );
}

/** The catalogue's masthead: the current view's best-rated backdrop fading into
 *  the ground under the heading, its count beneath it, and one sideways strip of
 *  filters under both. `insetRight` keeps room clear for the letter rail. */
export function CatalogueHeader(props: Readonly<CatalogueHeaderProps>) {
  const { title, backdrop, insetRight = 0, children } = props;
  const insets = useSafeAreaInsets();
  const gutters = useGutters();
  const lead = backdrop ? ART_LEAD - FADE_LEAD : spacing.sm;

  return (
    <Box style={{ paddingTop: insets.top + lead }}>
      {backdrop ? <ArtBackdrop art={backdrop} seed={title} /> : null}
      <ArtFade lead={backdrop ? FADE_LEAD : 0}>
        <HeaderHeading {...props} />
        <FadingRow start={gutters.left} end={gutters.right + insetRight}>
          {children}
        </FadingRow>
      </ArtFade>
    </Box>
  );
}

const s = styles({
  heading: { gap: 4, pb: spacing.md },
  eyebrow: { ...type.small, color: 'accentText', textTransform: 'uppercase', letterSpacing: 1.2 },
  title: { ...type.display, fontSize: textSizes.pageTitle },
  count: { ...type.caption, color: 'textMuted', tabular: true },
});
