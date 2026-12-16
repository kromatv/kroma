import {
  ageRatingOf,
  entryBackdrop,
  entryMetadata,
  entryMetaLine,
  entryPoster,
  entryTitle,
  type HomeEntry,
  posterColors,
} from '@kromatv/core';
import { useT } from '@kromatv/ui';
import {
  AgeRating,
  Box,
  Focusable,
  Img,
  mobileTypeSpec,
  Progress,
  shade,
  Skeleton,
  styles,
  Text,
  tintGradient,
  useStyles,
  Veil,
} from '@kromatv/ui/kit';
import { useWindowDimensions } from 'react-native';
import { type BillboardFrame, billboardFrame } from '#app/shared/layout/billboard-frame';
import { usePageWidth } from '#app/shared/layout/page-width.hook';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { BillboardActions } from './billboard-actions.component';
import { titleTarget } from './row-entry';

const FADE_LEAD = 72;
const ART_W = { backdrop: 1600, poster: 780 } as const;
const LEAD_RAMP = `linear-gradient(to bottom, ${shade(0)}, ${shade(0.38)}, ${shade(0.74)})`;
const BODY_RAMP = `linear-gradient(to bottom, ${shade(0.74)}, ${shade(0.9)})`;

const sDefinition = styles({
  wrap: { w: '100%', self: 'center', mt: 8 },
  art: { fill: true, radius: 'mobileHero' },
  panel: {
    absolute: true,
    start: 0,
    end: 0,
    bottom: 0,
    z: 2,
    radius: 'mobileHero',
    overflow: 'hidden',
  },
  lead: { h: FADE_LEAD },
  content: { align: 'center', gap: 8, px: 16, pb: 16 },
  kicker: { bg: 'accent', radius: 'pill', px: 10, py: 3, maxW: '100%' },
  title: { fontSize: mobileTypeSpec.title.size },
  facts: { row: true, align: 'center', gap: 8, maxW: '100%' },
  meta: { shrink: 1 },
  progress: { w: '100%', maxW: 480, mt: 2 },
});

function useBillboardFrame(art: Readonly<{ hasBackdrop: boolean }>): BillboardFrame {
  const { height } = useWindowDimensions();
  return billboardFrame({ page: usePageWidth(), windowHeight: height, ...art });
}

const frameBox = ({ maxWidth, aspectRatio, maxHeight }: BillboardFrame) => ({
  maxWidth,
  aspectRatio,
  maxHeight,
});

function useBillboardArt(entry: HomeEntry) {
  const { client, imageUrl } = useAppPlatform();
  const frame = useBillboardFrame({ hasBackdrop: Boolean(entryMetadata(entry)?.backdropUrl) });
  const art = frame.art === 'backdrop' ? entryBackdrop : entryPoster;
  return { frame, src: client && imageUrl(art(client, entry, ART_W[frame.art])) };
}

function BillboardArt({ entry, src }: Readonly<{ entry: HomeEntry; src: string | null }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const { TitleLink, openTitle } = useAppPlatform();
  const target = titleTarget(entry);

  return (
    <Focusable
      label={t('content.moreInfo')}
      onPress={() => openTitle(target)}
      style={s.art}
      asChild
    >
      <TitleLink {...target}>
        <Img
          src={src}
          background={tintGradient(posterColors(target.id))}
          radius="mobileHero"
          fill
        />
      </TitleLink>
    </Focusable>
  );
}

function BillboardFacts({ entry }: Readonly<{ entry: HomeEntry }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const meta = entryMetaLine(t, entry);

  return (
    <Box style={s.facts}>
      <AgeRating rating={ageRatingOf(entryMetadata(entry))} tone="art" />
      {meta ? (
        <Text variant="meta" color="white/85" lines={1} style={s.meta}>
          {meta}
        </Text>
      ) : null}
    </Box>
  );
}

function Kicker({ note }: Readonly<{ note: string }>) {
  const s = useStyles(sDefinition);

  return (
    <Box style={s.kicker}>
      <Text variant="overline" color="accentInk" lines={1}>
        {note}
      </Text>
    </Box>
  );
}

interface HeroBillboardProps {
  entry: HomeEntry;
  note?: string | null;
  progress?: number | null;
}

function BillboardCopy({ entry, note, progress }: Readonly<HeroBillboardProps>) {
  const s = useStyles(sDefinition);
  const title = entryTitle(entry);

  return (
    <Box style={s.content} pointerEvents="box-none">
      <Veil ramp={BODY_RAMP} />
      {note ? <Kicker note={note} /> : null}
      <Text
        variant="title"
        color="white"
        textAlign="center"
        lines={2}
        accessibilityRole="header"
        style={s.title}
      >
        {title}
      </Text>
      <BillboardFacts entry={entry} />
      <BillboardActions entry={entry} progress={progress} />
      {progress ? (
        <Box style={s.progress}>
          <Progress value={progress} thickness={3} label={title} />
        </Box>
      ) : null}
    </Box>
  );
}

/** A title the home opens on, its copy on a dark fade at the foot of art that opens its page. */
export function HeroBillboard({ entry, note, progress }: Readonly<HeroBillboardProps>) {
  const s = useStyles(sDefinition);
  const { frame, src } = useBillboardArt(entry);

  return (
    <Box style={[s.wrap, frameBox(frame)]}>
      <BillboardArt entry={entry} src={src} />
      <Box style={s.panel} pointerEvents="box-none">
        <Box style={s.lead} pointerEvents="none">
          <Veil ramp={LEAD_RAMP} />
        </Box>
        <BillboardCopy entry={entry} note={note} progress={progress} />
      </Box>
    </Box>
  );
}

/** The billboard's frame, held while the home is on its way. */
export function BillboardSkeleton() {
  const s = useStyles(sDefinition);
  const { PageGutters } = useAppPlatform();
  const frame = useBillboardFrame({ hasBackdrop: true });

  return (
    <PageGutters>
      {(gutters) => (
        <Box style={gutters} aria-hidden>
          <Box style={[s.wrap, frameBox(frame)]}>
            <Skeleton w="100%" h="100%" radius="mobileHero" />
          </Box>
        </Box>
      )}
    </PageGutters>
  );
}
