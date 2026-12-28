import type { MediaItem } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import {
  Badge,
  Box,
  ClampedText,
  Icon,
  Row,
  styles,
  Text,
  typeSpec as textRoles,
} from '@kromatv/ui/kit';
import {
  type EpisodeSeen,
  percentUnderWay,
  remainingMs,
} from '#tv/features/catalog/detail/episode-facts';
import { useEndsAt } from '#tv/shared/ui';

interface EpisodeTextProps {
  episode: MediaItem;
  seen: EpisodeSeen;
  lit: boolean;
  onRecapCut: (cut: boolean) => void;
}

const RECAP_W = 900;

/** An episode's name, whether it was seen, when it would end if it started now
 * and its recap, which brightens with the row. */
export function EpisodeText({ episode, seen, lit, onRecapCut }: Readonly<EpisodeTextProps>) {
  const recap = episode.metadata?.overview;
  return (
    <>
      <Row gap={12} wrap>
        <Text variant="subheadingTv" lines={1} style={s.title}>
          {episode.episodeTitle ?? episode.title}
        </Text>
        <SeenBadge seen={seen} />
      </Row>
      <EndsAt remaining={remainingMs(episode, seen)} />
      {recap ? (
        <Box maxW={RECAP_W}>
          <ClampedText style={s.recap} color={lit ? 'text/78' : 'text/60'} onCut={onRecapCut}>
            {recap}
          </ClampedText>
        </Box>
      ) : null}
    </>
  );
}

function SeenBadge({ seen }: Readonly<{ seen: EpisodeSeen }>) {
  const t = useT();
  if (seen.watched) {
    return (
      <Badge tone="success" size="tv">
        {t('content.watched')}
      </Badge>
    );
  }
  return percentUnderWay(seen) === null ? null : (
    <Badge tone="4K" size="tv">
      {t('content.inProgress')}
    </Badge>
  );
}

function EndsAt({ remaining }: Readonly<{ remaining: number }>) {
  const t = useT();
  const time = useEndsAt(remaining);
  if (!time) {
    return null;
  }
  return (
    <Row gap={9}>
      <Icon name="clock" size={24} thickness={1.8} color="accentText" />
      <Text style={s.endsAt} color="textDim">
        {t('content.endsAtShort', { time })}
      </Text>
    </Row>
  );
}

const s = styles({
  title: { shrink: 1 },
  endsAt: { fontSize: textRoles.metaTv.size, fontWeight: '500' },
  recap: { fontSize: textRoles.metaTv.size, lineHeight: 34, fontWeight: '400' },
});
