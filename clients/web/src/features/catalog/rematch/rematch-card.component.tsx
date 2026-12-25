import type { MatchCandidate } from '@kromatv/client/media';
import { posterColors } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, Focusable, Icon, Progress, Spinner, sv, Text, tintGradient } from '@kromatv/ui/kit';
import { confidencePercent, confidenceTone } from '#web/features/catalog/rematch/rematch-ranking';
import { Image } from '#web/shared/ui';

const candidateCard = sv({
  base: {
    w: '100%',
    overflow: 'hidden',
    radius: 'xl',
    border: 'white/8',
    bg: 'surface1',
    ':hover': { border: 'white/20', bg: 'surface2' },
    ':disabled': { opacity: 0.6 },
  },
  variants: {
    current: {
      true: {
        border: 'accent/50',
        bg: 'accent/8',
        ':hover': { border: 'accent/50', bg: 'accent/8' },
      },
      false: {},
    },
  },
  defaults: { current: false },
});

const POSTER_ASPECT = 2 / 3;
// The clamped runs keep their space whether or not TMDB filled them, so every
// card in the grid is the same height.
const META_H = 20;
const OVERVIEW_H = 40;
const PERCENT_W = 44;

export interface CandidateCardProps {
  candidate: MatchCandidate;
  busy: boolean;
  disabled: boolean;
  onPick: () => void;
}

/** One TMDB title the picker offers, drawn to a fixed box so a card with three
 * lines of plot and a card with none stay comparable. */
export function CandidateCard({ candidate, busy, disabled, onPick }: Readonly<CandidateCardProps>) {
  return (
    <Focusable
      sv={candidateCard}
      vars={{ current: candidate.current }}
      disabled={disabled}
      busy={busy}
      label={candidate.title}
      onPress={onPick}
    >
      <Box w="100%" aspect={POSTER_ASPECT} bg="surface2">
        <CandidatePoster candidate={candidate} />
        {candidate.current ? <CurrentBadge /> : null}
        {busy ? (
          <Box fill center bg="black/55">
            <Spinner size={22} color="white" />
          </Box>
        ) : null}
      </Box>
      <Box gap={4} px={12} pt={10} pb={12}>
        <CandidateText candidate={candidate} />
        <Confidence score={candidate.score} />
      </Box>
    </Focusable>
  );
}

type OfCandidate = Readonly<{ candidate: MatchCandidate }>;

function CandidatePoster({ candidate }: OfCandidate) {
  return (
    <Image
      src={candidate.posterUrl ?? null}
      fit="cover"
      fill
      background={tintGradient(posterColors(String(candidate.tmdbId)))}
      fallback={
        <Box fill center>
          <Icon name="photo" size={26} color="glyphDim" />
        </Box>
      }
    />
  );
}

function CurrentBadge() {
  const t = useT();
  return (
    <Box absolute start={8} top={8} row align="center" gap={4} radius="pill" bg="accent" px={8}>
      <Icon name="check" size={12} color="accentInk" thickness={2.6} />
      <Text variant="overline" color="accentInk" py={4}>
        {t('rematch.current')}
      </Text>
    </Box>
  );
}

function CandidateText({ candidate }: OfCandidate) {
  const t = useT();
  const { title, originalTitle, year, overview, tmdbId } = candidate;
  const otherTitle = originalTitle === title ? null : originalTitle;
  const facts = [year, otherTitle, t('rematch.tmdbId', { id: tmdbId })].filter(Boolean);
  return (
    <>
      <Text variant="label" lines={1}>
        {title}
      </Text>
      <Text variant="meta" color="textMuted" lines={1} minH={META_H}>
        {facts.join(' · ')}
      </Text>
      <Box minH={OVERVIEW_H}>
        {overview ? (
          <Text variant="meta" color="textDim" lines={2}>
            {overview}
          </Text>
        ) : null}
      </Box>
    </>
  );
}

function Confidence({ score }: Readonly<{ score: number }>) {
  const t = useT();
  const percent = confidencePercent(score);
  const tone = confidenceTone(score);
  return (
    <Box row align="center" gap={8} pt={6}>
      <Box flex>
        <Progress
          value={score}
          thickness={4}
          rounded
          color={tone}
          trackColor="white/12"
          label={t('rematch.confidence', { score: percent })}
        />
      </Box>
      <Text variant="overline" color={tone} w={PERCENT_W} textAlign="end" lines={1}>
        {t('rematch.confidenceValue', { score: percent })}
      </Text>
    </Box>
  );
}
