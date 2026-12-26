import { useT } from '@kromatv/ui';
import { Button, radius as cornerRadius, Row, styles } from '@kromatv/ui/kit';
import type { ComponentProps } from 'react';
import { type EpisodeSeen, percentUnderWay } from '#tv/features/catalog/detail/episode-facts';
import type { FocusWatch } from '#tv/features/catalog/detail/use-focus-holder.hook';

/** The buttons of an episode's row, left to right. */
export type EpisodeAction = 'play' | 'seen' | 'report' | 'read';

interface EpisodeActionsProps {
  seen: EpisodeSeen;
  onPlay: () => void;
  onToggleWatched: () => void;
  onReport: () => void;
  onRead?: () => void;
  watch: (action: EpisodeAction) => FocusWatch;
}

type RowButtonProps = Omit<ComponentProps<typeof Button>, 'variant' | 'style'>;

function RowButton(button: Readonly<RowButtonProps>) {
  return <Button {...button} variant="outline" style={s.button} />;
}

/** What an episode's row offers, its whole recap only where there is an `onRead`.
 * `watch` hears which button has the focus, so the row can light up around it. */
export function EpisodeActions({ seen, watch, ...on }: Readonly<EpisodeActionsProps>) {
  const t = useT();
  return (
    <Row gap={12} wrap mt={8}>
      <RowButton
        {...watch('play')}
        active
        icon="player-play-filled"
        label={t(percentUnderWay(seen) === null ? 'player.play' : 'player.resume')}
        onPress={on.onPlay}
      />
      <RowButton
        {...watch('seen')}
        active={seen.watched}
        pressed={seen.watched}
        icon="check"
        label={t(seen.watched ? 'content.watched' : 'content.markWatched')}
        onPress={on.onToggleWatched}
      />
      <RowButton
        {...watch('report')}
        icon="alert-triangle"
        label={t('report.actionShort')}
        onPress={on.onReport}
      />
      {on.onRead ? <ReadButton {...watch('read')} onPress={on.onRead} /> : null}
    </Row>
  );
}

function ReadButton(button: Readonly<FocusWatch & { onPress: () => void }>) {
  return <RowButton {...button} icon="article" label={useT()('person.readMore')} />;
}

const s = styles({
  button: { py: 12, px: 19, radius: cornerRadius.control },
});
