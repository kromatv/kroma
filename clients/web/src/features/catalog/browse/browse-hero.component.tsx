import {
  Box,
  backdropBlur,
  classes,
  type StyleScope,
  sharedStyle,
  styles,
  Text,
  useBreakpoint,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { BrowseArt } from '#web/features/catalog/browse/browse-art.component';
import { BrowseTitle } from '#web/features/catalog/browse/browse-title.component';
import { PAGE_GUTTER } from '#web/shared/ui/page/page';

const sDefinition = styles({
  band: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'flex-end',
    overflow: 'hidden',
    mt: -36,
    minHeight: 'clamp(230px, 26vw, 340px)',
    pt: 64,
    pb: 20,
  },
  credit: {
    position: 'absolute',
    bottom: 12,
    animationKeyframes: 'fade-in',
    animationDuration: '900ms',
    animationTimingFunction: 'var(--ease-out)',
  },
  countFrost: backdropBlur(4),
  tabular: { fontVariant: ['tabular-nums'] },
});

const bleed = (gutter: number, scope: StyleScope) =>
  sharedStyle(
    `bleed:${gutter}`,
    {
      marginStart: -gutter,
      marginEnd: -gutter,
      paddingStart: gutter,
      paddingEnd: gutter,
    },
    scope,
  );

const creditAt = (end: number, scope: StyleScope) => sharedStyle(`credit:${end}`, { end }, scope);

export interface BrowseHeroProps {
  heading: string;
  eyebrow: string;
  countText?: string;
  backdrop?: string | null;
  creditTitle?: string;
  /** What the artwork's credit keeps clear at its end for the A to Z rail, in px. */
  reserve?: number;
}

/** The top of a browse page: its heading and its count over the artwork of one
 * of its titles, which is credited in the corner. */
export function BrowseHero({
  heading,
  eyebrow,
  countText,
  backdrop = null,
  creditTitle,
  reserve = 0,
}: Readonly<BrowseHeroProps>) {
  const scope = useStyleScope();
  useThemeVersion();
  const s = useStyles(sDefinition);
  const gutter = PAGE_GUTTER[useBreakpoint()];
  return (
    <section className={classes(s.band, bleed(gutter, scope))}>
      <BrowseArt src={backdrop} />
      <Box>
        <Text variant="overline" color="accent" mb={10}>
          {eyebrow}
        </Text>
        <Box row wrap align="baseline" gapX={16} gapY={12}>
          <BrowseTitle>{heading}</BrowseTitle>
          {countText ? <Count text={countText} /> : null}
        </Box>
      </Box>
      {backdrop && creditTitle ? (
        <Credit key={creditTitle} title={creditTitle} end={gutter + reserve} />
      ) : null}
    </section>
  );
}

function Count({ text }: Readonly<{ text: string }>) {
  const s = useStyles(sDefinition);
  return (
    <Box radius="pill" border="white/10" bg="black/30" px={16} py={6} style={s.countFrost}>
      <Text variant="meta" color="textMuted" style={s.tabular}>
        {text}
      </Text>
    </Box>
  );
}

function Credit({ title, end }: Readonly<{ title: string; end: number }>) {
  const scope = useStyleScope();
  const s = useStyles(sDefinition);
  return (
    <Box style={[s.credit, creditAt(end, scope)]}>
      <Text variant="meta" color="white/56" onArt>
        {title}
      </Text>
    </Box>
  );
}
