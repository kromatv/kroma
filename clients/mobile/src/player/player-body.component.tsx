import { useEffect, useEffectEvent } from 'react';
import { useT } from '#mobile/lib/i18n';
import { FailedPlayback } from './failed-playback.component';
import { PlayerStage } from './player-stage.component';
import { PlayerTrouble } from './player-trouble.component';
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

function StoppedPlayer({ reason, onBack }: Readonly<{ reason: string; onBack(): void }>) {
  const t = useT();
  return (
    <PlayerTrouble
      icon="player-stop"
      title={t('player.stoppedDefault')}
      hint={reason}
      onBack={onBack}
    />
  );
}

export function PlayerBody({ onRetry, onPosition, ...source }: PlayerBodyProps) {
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
    return <StoppedPlayer reason={stopped} onBack={exits.exit} />;
  }
  if (engine.failed) {
    return (
      <FailedPlayback
        failure={engine.failure}
        streamed={!localUri}
        onBack={exits.exit}
        onRetry={() => onRetry(engine.cur)}
      />
    );
  }
  return <PlayerStage {...{ source, playback, presentation, related, exits }} />;
}
