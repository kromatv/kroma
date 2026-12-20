import type { CrewMember, MediaItem } from '@kromatv/client/media';
import { canDirectPlay, posterColors } from '@kromatv/core';
import { useT, useThemeAudio } from '@kromatv/ui';
import {
  AgeRating,
  type AgeRatingValue,
  BackButton,
  Badge,
  Box,
  Button,
  classes,
  Ground,
  IconButton,
  styles,
  Text,
  useBreakpoint,
  useStyleScope,
  useStyles,
  useThemeVersion,
} from '@kromatv/ui/kit';
import { type ReactNode, useSyncExternalStore } from 'react';
import {
  DirectorsLine,
  HeroFields,
  HeroTitle,
  ListButton,
} from '#web/features/catalog/detail/detail-hero-parts.component';
import {
  HERO_TEXT_END,
  HeroBackdrop,
  PHONE_COPY_TOP,
} from '#web/features/catalog/detail/hero-backdrop.component';
import { wash } from '#web/shared/lib/style/art-styles';
import type { QualityTone } from '#web/shared/lib/catalog/quality-badges';
import { Image } from '#web/shared/ui';

export type { SimilarItem } from '#web/features/catalog/detail/detail-rails';
export { CastRail, SimilarRail } from '#web/features/catalog/detail/detail-rails';
export {
  audioFlagLabel,
  audioString,
  langName,
  subString,
} from '#web/features/catalog/detail/media-labels';
export type { QualityTone } from '#web/shared/lib/catalog/quality-badges';
export { qualityBadges } from '#web/shared/lib/catalog/quality-badges';

// The text column is an element rather than a <Box>, and a flex column at
// that: a plain block leaves react-native-web's <Text> at its own `display:
// inline`, and three of them in a row then run together as one paragraph with
// their margins dropped, which is what put the director, the tagline and the
// overview on the same line.
const sDefinition = styles({
  frame: { position: 'relative', minHeight: '62vh' },
  gutter: { paddingStart: 'var(--gutter-web)', paddingEnd: 'var(--gutter-web)' },
  text: {
    display: 'flex',
    flexDirection: 'column',
    flex: true,
    maxWidth: 600,
  },
  noCaps: { textTransform: 'none' },
  italic: { fontStyle: 'italic' },
});

const subscribeNever = () => () => {};

const CORNER_LEFT = { base: 16, md: 32 } as const;
const CORNER_TOP = { base: 16, md: 26 } as const;
const HERO_GAP = { base: 24, md: 40 } as const;
const HERO_PAD_TOP = { base: PHONE_COPY_TOP, md: 90 } as const;
const POSTER_W = { base: '30%', lg: 240 } as const;
const POSTER_MAX_W = { base: 192, lg: 240 } as const;

export interface DetailHeroProps {
  art: { id: string; backdrop: string | null; poster: string };
  overline: string;
  title: string;
  originalTitle?: string | null;
  rating?: number | null;
  ageRating?: AgeRatingValue | null;
  meta: string;
  badges: QualityTone[];
  audioFlag?: string | null;
  directors?: CrewMember[];
  studios?: readonly string[];
  countries?: readonly string[];
  originalLanguage?: string | null;
  tags?: readonly string[];
  tagline?: string | null;
  overview?: string | null;
  audio?: string;
  subtitles?: string;
  playLabel?: string;
  primaryAction?: ReactNode;
  onBack: () => void;
  onPlay?: () => void;
  inList?: boolean;
  onToggleList?: () => void;
  togetherAction?: ReactNode;
  rateAction?: ReactNode;
  moreAction?: ReactNode;
  playable?: MediaItem | null;
  themeUrl?: string | null;
}

/** Full-bleed cinematic detail hero shared by the movie and series fiches
 * (matches the web DETAIL section of KROMA.dc.html). */
export function DetailHero({
  art,
  overline,
  title,
  originalTitle,
  rating,
  ageRating,
  meta,
  badges,
  audioFlag,
  directors,
  studios,
  countries,
  originalLanguage,
  tags,
  tagline,
  overview,
  audio,
  subtitles,
  playLabel,
  primaryAction,
  onBack,
  onPlay,
  inList,
  onToggleList,
  togetherAction,
  rateAction,
  moreAction,
  playable,
  themeUrl,
}: Readonly<DetailHeroProps>) {
  const scope = useStyleScope();
  useThemeVersion();

  const s = useStyles(sDefinition);

  const t = useT();
  const [c1, c2] = posterColors(art.id);
  const heroGradient = `linear-gradient(135deg, ${c1}, ${c2})`;
  const theme = useThemeAudio(themeUrl);
  // A side column would crush the text into a sliver on a phone, so it is not
  // rendered there rather than hidden with its artwork still fetched.
  const wide = useBreakpoint() !== 'base';

  // Direct-play depends on the runtime's codecs (navigator/MediaSource), so it
  // must stay client-only, or SSR would compute a mismatched hydration value.
  const unsupported = useSyncExternalStore(
    subscribeNever,
    () => {
      if (!playable) {
        return null;
      }
      const v = canDirectPlay(playable);
      return v.canDirectPlay ? null : t(v.messageKey, v.messageVars);
    },
    () => null,
  );

  return (
    <div className={classes(s.frame)}>
      <HeroBackdrop backdrop={art.backdrop} gradient={heroGradient} />

      <Box absolute z={3} start={CORNER_LEFT} top={CORNER_TOP}>
        <Ground tone="dark">
          <BackButton diameter={42} label={t('common.back')} onPress={onBack} />
        </Ground>
      </Box>

      <ThemeToggle theme={theme} />

      <div className={classes(s.gutter)}>
        <Box row wrap align="flex-start" gap={HERO_GAP} pb={26} pt={HERO_PAD_TOP}>
          {wide ? (
            <Box
              w={POSTER_W}
              maxW={POSTER_MAX_W}
              aspect={2 / 3}
              shrink={0}
              overflow="hidden"
              radius="xl"
              style={wash(c1, c2, undefined, scope)}
            >
              <Image src={art.poster} fit="cover" fill />
            </Box>
          ) : null}

          <div className={classes(s.text)}>
            <Text variant="overline" color="accent" mb={12} style={s.noCaps} onArt>
              {overline}
            </Text>
            <HeroTitle title={title} originalTitle={originalTitle} />

            <Box row wrap align="center" gap={10} mb={18}>
              {rating ? (
                <>
                  <Text variant="label" color="accent" onArt>
                    {`${rating.toFixed(1)}★`}
                  </Text>
                  <Text variant="meta" color="white/56" onArt>
                    ·
                  </Text>
                </>
              ) : null}
              <AgeRating rating={ageRating} />
              <Text variant="meta" color="white/72" onArt>
                {meta}
              </Text>
              {badges.map((b) => (
                <Badge key={b} tone={b}>
                  {b}
                </Badge>
              ))}
              {audioFlag ? <Badge tone="warning">{audioFlag}</Badge> : null}
            </Box>

            <DirectorsLine directors={directors} />

            {tagline ? (
              <Text variant="meta" color="white/72" mb={12} style={s.italic} onArt>
                {tagline}
              </Text>
            ) : null}
            {overview ? (
              <Text variant="body" color="white/86" mb={22} lines={wide ? undefined : 4} onArt>
                {overview}
              </Text>
            ) : null}

            <Box row wrap align="center" gap={14}>
              {primaryAction ??
                (onPlay ? (
                  <Button
                    icon="player-play-filled"
                    label={playLabel ?? t('content.play')}
                    onPress={onPlay}
                  />
                ) : null)}
              {togetherAction}
              <ListButton inList={inList} onToggle={onToggleList} />
              {rateAction}
              {moreAction}
            </Box>

            {unsupported ? (
              <Text variant="meta" color="textMuted" mt={14} onArt>
                {unsupported}
              </Text>
            ) : null}
          </div>
        </Box>
        <Box maxW={HERO_TEXT_END} pb={36}>
          <HeroFields
            audio={audio}
            subtitles={subtitles}
            studios={studios}
            countries={countries}
            originalLanguage={originalLanguage}
            tags={tags}
          />
        </Box>
      </div>
    </div>
  );
}

function ThemeToggle({ theme }: Readonly<{ theme: ReturnType<typeof useThemeAudio> }>) {
  const t = useT();
  if (!theme.active) {
    return null;
  }
  return (
    <Box absolute z={3} end={CORNER_LEFT} top={CORNER_TOP}>
      <Ground tone="dark">
        <IconButton
          variant="scrim"
          diameter={42}
          glyph={19}
          icon={theme.muted ? 'volume-off' : 'volume'}
          label={theme.muted ? t('content.unmuteTheme') : t('content.muteTheme')}
          onPress={theme.toggle}
        />
      </Ground>
    </Box>
  );
}
