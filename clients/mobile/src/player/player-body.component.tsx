import { useEffect, useEffectEvent } from 'react';
import { useT } from '#mobile/lib/i18n';
import { playbackFailureCopy } from './playback-failure';
import { PlayerStage } from './player-stage.component';
import { PlayerStatusScreen } from './player-status-screen.component';
import { type PlayedSource, usePlayback } from './use-playback.hook';
import { usePlaybackReport } from './use-playback-report.hook';
import { usePlayerExits } from './use-player-exits.hook';
import { usePlayerPresentation } from './use-player-presentation.hook';
import { useRelatedTitles } from './use-related-titles.hook';

type PlayerBodyProps = Readonly<
  PlayedSource & {
    onRetry(positionSec: number): void;
    onPosition(positionSec: number): void;
  }
>;

export function PlayerBody({ onRetry, onPosition, ...source }: PlayerBodyProps) {
  const t = useT();
  const { item, localUri } = source;
  const playback = usePlayback(source);
  const { engine } = playback;
  const presentation = usePlayerPresentation();
  const rememberPosition = useEffectEvent(() => onPosition(engine.cur));
  useEffect(() => () => rememberPosition(), []);
  const related = useRelatedTitles(item, { online: !localUri });
  const stopped = usePlaybackReport(item, playback);
  const exits = usePlayerExits({ item, engine, next: related.next });

  if (stopped !== null) {
    return (
      <PlayerStatusScreen message={stopped || t('player.stoppedDefault')} onBack={exits.exit} />
    );
  }
  if (engine.failed) {
    return (
      <PlayerStatusScreen
        {...playbackFailureCopy(engine.failure, t)}
        detail={engine.failure?.detail}
        onBack={exits.exit}
        onRetry={() => onRetry(engine.cur)}
      />
    );
  }
  return <PlayerStage {...{ source, playback, presentation, related, exits }} />;
}
