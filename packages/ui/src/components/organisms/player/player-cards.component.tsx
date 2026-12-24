import type { PlayerView } from './hooks/use-player-root.hook';
import { px, sideGutter, TOP_BAR_HEIGHT } from './lib/metrics';
import { CreditsCard } from './parts/credits-card';
import { ResumePrompt } from './parts/resume-prompt';
import { StatsPanel } from './parts/stats-panel';

interface PlayerCardsProps {
  player: PlayerView;
  title: string;
}

function ResumeCard({ player, title }: Readonly<PlayerCardsProps>) {
  const { c, slots, notice, layout, chrome } = player;
  if (!slots.resume) {
    return null;
  }
  return (
    <ResumePrompt
      at={slots.resume.at}
      title={title}
      art={slots.resume.art}
      shown={notice.shown}
      secondsLeft={notice.secondsLeft}
      total={notice.total}
      scale={layout.metrics.scale}
      lift={chrome.introLift}
      stageHeight={layout.stageSize.height}
      onHold={notice.holdOpen}
      onResume={notice.dismiss}
      onStartOver={() => {
        notice.dismiss();
        c.seekTo(0);
      }}
    />
  );
}

function NextCard({ player }: Readonly<{ player: PlayerView }>) {
  const { slots, layout, chrome } = player;
  const { show, secondsLeft, total, cancel } = player.ending.credits;
  const { next, onPlay } = slots.credits;
  if (!show || !next) {
    return null;
  }
  return (
    <CreditsCard
      item={next}
      secondsLeft={secondsLeft}
      total={total}
      scale={layout.metrics.scale}
      lift={chrome.introLift}
      stageHeight={layout.stageSize.height}
      onPlay={() => onPlay?.()}
      onCancel={cancel}
    />
  );
}

/** What stands over the picture and under the controls: the resume card, the next
 *  episode's card and the statistics. */
export function PlayerCards({ player, title }: Readonly<PlayerCardsProps>) {
  const { c, statsOn, setStatsOn, layout } = player;
  const { scale } = layout.metrics;
  return (
    <>
      <ResumeCard player={player} title={title} />
      <NextCard player={player} />
      {statsOn ? (
        <StatsPanel
          controller={c}
          top={px(scale, TOP_BAR_HEIGHT)}
          start={sideGutter(scale)}
          onClose={() => setStatsOn(false)}
        />
      ) : null}
    </>
  );
}
