import type { SubjectId } from '@kromatv/client/media';
import { entryId, entryTitle, type HomeEntry, sizedImageUrl } from '@kromatv/core';
import {
  AgeRating,
  Box,
  Button,
  Icon,
  Progress,
  styles,
  Text,
  typeSpec as textRoles,
  useStyles,
} from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions } from 'react-native';
import { billboardFrame } from '#mobile/lib/billboard-frame';
import { featuredAgeRating, featuredMetaLine } from '#mobile/lib/featured';
import { entryRoute } from '#mobile/lib/home-sections';
import { useT } from '#mobile/lib/i18n';
import { useGutters, useIsWide, usePageWidth } from '#mobile/lib/layout';
import { useMyList } from '#mobile/lib/my-list.hook';
import { usePlay } from '#mobile/lib/play.hook';
import { useClient } from '#mobile/lib/session';
import { radius, spacing, type } from '#mobile/lib/theme';
import { ArtFade } from './art-fade.component';
import { FadeImage } from './fade-image.component';

const FADE_LEAD = 72;
const TITLE_SIZE = textRoles.subheadingTv.size;
const TITLE_LEADING = 1.15;

function useBillboardArt(entry: HomeEntry) {
  const client = useClient();
  const page = usePageWidth();
  const { height } = useWindowDimensions();
  const wide = useIsWide();
  const gutters = useGutters();
  const { artwork } = client.media;
  const media = entry.type === 'movie' ? entry.item : entry.show;
  const backdrop = artwork.backdropFor(media);
  const poster =
    entry.type === 'movie' ? artwork.posterFor(entry.item) : artwork.showPosterFor(entry.show);
  const frame = billboardFrame({
    room: page - gutters.left - gutters.right,
    page,
    windowHeight: height,
    wide,
    hasBackdrop: backdrop !== null,
  });
  const uri =
    frame.art === 'backdrop' ? sizedImageUrl(backdrop ?? poster, 1600) : sizedImageUrl(poster, 780);
  return { ...frame, uri };
}

function ListToggle({ id }: Readonly<{ id: SubjectId }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const { inList, toggle } = useMyList(id);
  const label = inList ? t('content.inList') : t('nav.myList');

  return (
    <Pressable
      onPress={toggle}
      style={({ pressed }) => [s.listAction, pressed && s.listActionPressed]}
      accessibilityRole="button"
      accessibilityState={{ selected: inList }}
      accessibilityLabel={label}
    >
      <Icon
        name={inList ? 'bookmark-filled' : 'bookmark'}
        size={24}
        thickness={2.2}
        color={inList ? 'accentText' : 'white'}
      />
      <Text lines={1} style={[s.listLabel, inList && s.listLabelActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

function BillboardActions({
  entry,
  progress,
}: Readonly<{ entry: HomeEntry; progress?: number | null }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const router = useRouter();
  const { play } = usePlay();
  const start = () => {
    if (entry.type === 'movie') {
      void play(entry.item.id);
      return;
    }
    router.push(entryRoute(entry));
  };

  return (
    <Box style={s.buttons}>
      <Button
        icon="player-play-filled"
        label={progress ? t('player.resume') : t('player.play')}
        style={s.play}
        onPress={start}
      />
      <ListToggle id={entry.type === 'movie' ? entry.item.id : entry.show.id} />
    </Box>
  );
}

function BillboardFacts({ entry }: Readonly<{ entry: HomeEntry }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const meta = featuredMetaLine(t, entry);

  return (
    <Box style={s.facts}>
      <AgeRating rating={featuredAgeRating(entry)} tone="art" />
      {meta ? (
        <Text lines={1} style={s.meta}>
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
      <Text lines={1} style={s.kickerText}>
        {note}
      </Text>
    </Box>
  );
}

export interface HeroBillboardProps {
  entry: HomeEntry;
  progress?: number | null;
  note?: string | null;
}

function BillboardCopy({ entry, progress, note }: Readonly<HeroBillboardProps>) {
  const s = useStyles(sDefinition);

  return (
    <Box style={s.content} pointerEvents="box-none">
      {note ? <Kicker note={note} /> : null}
      <Text lines={2} style={s.title}>
        {entryTitle(entry)}
      </Text>
      <BillboardFacts entry={entry} />
      <BillboardActions entry={entry} progress={progress} />
      {progress ? (
        <Box style={s.progress}>
          <Progress value={progress} thickness={3} />
        </Box>
      ) : null}
    </Box>
  );
}

/** The title a home opens on, its title, facts and actions standing on a dark
 *  fade at the foot of its artwork. `note` is the line over its title saying
 *  why it is there, left out when the server gave none. */
export function HeroBillboard({ entry, progress, note }: Readonly<HeroBillboardProps>) {
  const s = useStyles(sDefinition);
  const router = useRouter();
  const art = useBillboardArt(entry);

  return (
    <Box style={[s.wrap, { width: art.width, height: art.height }]}>
      <Pressable onPress={() => router.push(entryRoute(entry))} style={StyleSheet.absoluteFill}>
        <FadeImage
          uri={art.uri}
          seed={entryId(entry)}
          radius={radius.xl}
          style={StyleSheet.absoluteFill}
        />
      </Pressable>
      <ArtFade lead={FADE_LEAD} tone="art" style={s.panel}>
        <BillboardCopy entry={entry} progress={progress} note={note} />
      </ArtFade>
    </Box>
  );
}

const sDefinition = styles({
  wrap: { self: 'center', mt: spacing.sm, radius: radius.xl, overflow: 'hidden' },
  panel: { absolute: true, start: 0, end: 0, bottom: 0 },
  content: { align: 'center', gap: 8, px: spacing.md, pb: spacing.md },
  kicker: { bg: 'accent', radius: 'pill', px: 10, py: 3, maxW: '100%' },
  kickerText: {
    ...type.small,
    color: 'accentInk',
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  title: {
    ...type.display,
    color: 'white',
    textAlign: 'center',
    fontSize: TITLE_SIZE,
    lineHeight: Math.round(TITLE_SIZE * TITLE_LEADING),
  },
  meta: { ...type.caption, color: 'white/85', shrink: 1 },
  facts: { row: true, align: 'center', gap: 8, maxW: '100%' },
  buttons: { row: true, align: 'center', gap: 14, w: '100%', maxW: 480, mt: 6 },
  play: { flex: true },
  listAction: { align: 'center', gap: 3, minW: 64, py: 4 },
  listActionPressed: { opacity: 0.7 },
  listLabel: { ...type.small, color: 'white/80' },
  listLabelActive: { color: 'accentText' },
  progress: { w: '100%', maxW: 480, mt: 2 },
});
