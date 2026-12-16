import type { CastMember } from '@kromatv/client/media';
import {
  genreLabels,
  genreSegment,
  genreSlugs,
  posterColors,
  sizedImageUrl,
  type TitleGenres,
} from '@kromatv/core';
import { Box, Chip, PersonCard, styles, tintGradient, useStyles } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { ScrollView } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { useGutters } from '#mobile/lib/layout';
import { useClient } from '#mobile/lib/session';

export { DetailActions } from './detail-actions.component';

const MAX_GENRE_CHIPS = 4;

export function GenreChips({ meta }: Readonly<{ meta: TitleGenres | null | undefined }>) {
  const s = useStyles(sDefinition);

  const router = useRouter();
  const t = useT();
  const slugs = genreSlugs(meta).slice(0, MAX_GENRE_CHIPS);
  const labels = genreLabels(t, meta);
  if (slugs.length === 0) {
    return null;
  }
  return (
    <Box style={s.genreRow}>
      {slugs.map((slug, index) => (
        <Chip
          key={slug}
          label={labels[index] ?? slug}
          onPress={() => router.push(`/genre/${genreSegment(slug)}` as never)}
        />
      ))}
    </Box>
  );
}

/** Circular cast photos; tapping a member opens their credits page. */
export function CastRail({ cast }: Readonly<{ cast: CastMember[] }>) {
  const s = useStyles(sDefinition);

  const client = useClient();
  const router = useRouter();
  const gutters = useGutters();
  if (cast.length === 0) {
    return null;
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={[s.castRail, gutters.style]}
    >
      {cast.slice(0, 15).map((member) => (
        <PersonCard
          key={member.name}
          size="sm"
          name={member.name}
          role={member.character}
          photo={sizedImageUrl(client.media.artwork.resolve(member.profileUrl), 320)}
          gradient={tintGradient(posterColors(member.name))}
          onPress={() => router.push(`/person/${encodeURIComponent(member.name)}` as never)}
        />
      ))}
    </ScrollView>
  );
}

const sDefinition = styles({
  genreRow: { row: true, wrap: true, gap: 8 },
  castRail: { gap: 12 },
});
