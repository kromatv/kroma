import { heldPage, type RowEntry } from '@kromatv/app';
import { entryBackdrop, entryId, entryTitle, sizedImageUrl, synopsisLead } from '@kromatv/core';
import { Box, styles, Text, useStyles } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { Pressable } from 'react-native';
import { FadeImage } from '#mobile/components/fade-image.component';
import { TitleMenu } from '#mobile/components/title-menu/title-menu.component';
import { entryRoute } from '#mobile/lib/home-sections';
import { useT } from '#mobile/lib/i18n';
import { useGutters, useIsWide, usePageWidth } from '#mobile/lib/layout';
import { useClient } from '#mobile/lib/session';
import { radius, spacing, type } from '#mobile/lib/theme';

const STACKED = { budget: 160, lines: undefined } as const;
const BESIDE = { budget: 320, lines: 6 } as const;
const COPY = { share: 0.38, min: 280, max: 520 } as const;

function besideCopyWidth(width: number): number {
  return Math.min(Math.max(width * COPY.share, COPY.min), COPY.max);
}

function useSpotlightFrame() {
  const gutters = useGutters();
  return { width: usePageWidth() - gutters.left - gutters.right, start: gutters.left };
}

type Layout = 'beside' | 'stacked';

function useLook(layout: Layout, width: number) {
  const s = useStyles(sDefinition);
  return layout === 'beside'
    ? {
        ...BESIDE,
        card: s.cardBeside,
        text: s.textBeside,
        textWidth: besideCopyWidth(width),
        title: s.titleBeside,
        overview: s.overviewBeside,
      }
    : {
        ...STACKED,
        card: s.card,
        text: s.text,
        textWidth: undefined,
        title: s.title,
        overview: s.overview,
      };
}

type Look = ReturnType<typeof useLook>;

function SpotlightText({ entry, note, look }: Readonly<RowEntry & { look: Look }>) {
  const s = useStyles(sDefinition);
  const synopsis = synopsisLead(
    (entry.type === 'movie' ? entry.item : entry.show).metadata?.overview,
    look.budget,
  );

  return (
    <Box style={look.text} w={look.textWidth}>
      {note ? (
        <Text lines={1} style={s.note}>
          {note}
        </Text>
      ) : null}
      <Text lines={2} style={look.title}>
        {entryTitle(entry)}
      </Text>
      {synopsis ? (
        <Text lines={look.lines} style={look.overview}>
          {synopsis}
        </Text>
      ) : null}
    </Box>
  );
}

function SpotlightArt({
  entry,
  width,
  beside,
}: Readonly<{ entry: RowEntry['entry']; width: number; beside: boolean }>) {
  const s = useStyles(sDefinition);
  const client = useClient();
  const image = (
    <FadeImage
      uri={sizedImageUrl(entryBackdrop(client, entry), width)}
      seed={entryId(entry)}
      style={beside ? s.fill : s.art}
    />
  );
  if (!beside) {
    return image;
  }
  return (
    <Box style={s.artBeside}>
      <Box style={s.art} />
      {image}
    </Box>
  );
}

/** One title across the page: its backdrop, why it was picked and the start of
 *  its synopsis, stacked on a phone and side by side once the page is wide. */
export function SpotlightCard({ row }: Readonly<{ row: RowEntry }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const router = useRouter();
  const frame = useSpotlightFrame();
  const layout: Layout = useIsWide() ? 'beside' : 'stacked';
  const beside = layout === 'beside';
  const look = useLook(layout, frame.width);
  const art = <SpotlightArt entry={row.entry} width={frame.width} beside={beside} />;

  return (
    <Box ms={frame.start}>
      <TitleMenu title={heldPage(row.entry)} radius={radius.lg}>
        {(onLongPress) => (
          <Pressable
            onPress={() => router.push(entryRoute(row.entry))}
            onLongPress={onLongPress}
            accessibilityRole="button"
            accessibilityLabel={entryTitle(row.entry)}
            accessibilityHint={t('content.seeDetails')}
            style={({ pressed }) => [look.card, { width: frame.width }, pressed && s.cardPressed]}
          >
            {beside ? null : art}
            <SpotlightText {...row} look={look} />
            {beside ? art : null}
          </Pressable>
        )}
      </TitleMenu>
    </Box>
  );
}

const sDefinition = styles({
  card: { self: 'flex-start', bg: 'surface1', radius: radius.lg, overflow: 'hidden' },
  cardBeside: {
    self: 'flex-start',
    row: true,
    bg: 'surface1',
    radius: radius.lg,
    overflow: 'hidden',
  },
  cardPressed: { opacity: 0.75 },
  art: { w: '100%', aspectRatio: 16 / 9 },
  artBeside: { grow: 1, basis: 0 },
  fill: { absolute: true, top: 0, bottom: 0, start: 0, end: 0 },
  text: { gap: spacing.xs, p: spacing.md },
  textBeside: {
    shrink: 0,
    justify: 'center',
    gap: spacing.sm,
    p: spacing.xl,
  },
  note: { ...type.caption, color: 'accentText', fontWeight: '700' },
  title: { ...type.heading },
  titleBeside: { ...type.title },
  overview: { ...type.caption },
  overviewBeside: { ...type.body, color: 'textMuted' },
});
