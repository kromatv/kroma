import { sizedImageUrl } from '@kromatv/core';
import { ResumePrompt, useResumeNotice } from '@kromatv/ui';
import { useClient } from '#mobile/lib/session';
import { filmMoment } from '#mobile/player/film-moment';
import type { ChromeFrame } from './chrome-surface.component';
import type { FilmShortcuts, PlayedFilm } from './controls-layer.component';
import { SkipIntroButton, UpNextCard } from './overlays.component';

type FilmPromptsProps = Readonly<
  PlayedFilm &
    Pick<FilmShortcuts, 'next' | 'onPlayNext'> & { frame: ChromeFrame; resumedAt?: number }
>;

type ResumeOfferProps = Readonly<
  Pick<FilmPromptsProps, 'engine' | 'item' | 'frame'> & {
    at: number;
    notice: ReturnType<typeof useResumeNotice>;
  }
>;

function ResumeOffer({ engine, item, frame, at, notice }: ResumeOfferProps) {
  const client = useClient();
  return (
    <ResumePrompt
      at={at}
      title={item.title}
      art={sizedImageUrl(client.media.artwork.backdropFor(item), 400)}
      shown={notice.shown}
      secondsLeft={notice.secondsLeft}
      total={notice.total}
      lift={frame.lift}
      stageHeight={frame.height}
      onResume={notice.dismiss}
      onStartOver={() => {
        notice.dismiss();
        engine.seekTo(0);
      }}
    />
  );
}

function NextOffer({
  next,
  onPlayNext,
  bottom,
}: Pick<FilmPromptsProps, 'next' | 'onPlayNext'> & Readonly<{ bottom: number }>) {
  return next && onPlayNext ? (
    <UpNextCard next={next} onPlayNext={onPlayNext} bottom={bottom} />
  ) : null;
}

/** What a film offers over its picture as it goes: to start over when it opened
 * where it was left, to skip its intro, and what follows over its credits. */
export function FilmPrompts({
  engine,
  item,
  frame,
  next,
  onPlayNext,
  resumedAt = 0,
}: FilmPromptsProps) {
  const { cur, playing, waiting } = engine;
  const notice = useResumeNotice({ at: resumedAt || undefined, cur, playing, waiting });
  const { introEndSec, inCredits } = filmMoment(item, cur);
  const bottom = 40 + frame.insets.bottom;
  const introOffered = introEndSec !== null && !frame.visible && !notice.shown;
  return (
    <>
      {introOffered ? (
        <SkipIntroButton onPress={() => engine.seekTo(introEndSec)} bottom={bottom} />
      ) : null}
      {resumedAt ? <ResumeOffer {...{ engine, item, frame, notice }} at={resumedAt} /> : null}
      {inCredits ? <NextOffer next={next} onPlayNext={onPlayNext} bottom={bottom} /> : null}
    </>
  );
}
