import { Panel } from '#site/components/home/panel.component';
import { picture } from '#site/lib/pictures';
import { useSeen } from '#site/lib/use-seen.hook';
import { m } from '#site/paraglide/messages';

/** How loud the film is while the line below is said, from the film's own sound. */
const VOICE = [
  0.28, 0.94, 0.9, 0.48, 0.62, 0.22, 0.29, 0.49, 0.66, 0.7, 0.43, 0.39, 0.5, 0.58, 0.73, 0.49, 0.46,
  0.34, 0.34, 0.14, 1, 0.61, 0.47, 0.31, 0.09, 0.53, 0.5, 0.64, 0.72, 0.53, 0.19, 0.26, 0.49, 0.09,
];

const LASTS = 2.4;

const BARS = VOICE.map((loud, at) => ({
  id: `bar-${at}`,
  height: `${Math.max(8, loud * 100)}%`,
  transitionDelay: `${(at / VOICE.length) * LASTS}s`,
}));

const LINE = 'This blade has a dark past.'.split(' ');

function Voice() {
  return (
    <div className="flex h-12 items-center gap-[3px]" aria-hidden>
      {BARS.map(({ id, ...bar }) => (
        <span key={id} className="voice-bar" style={bar} />
      ))}
    </div>
  );
}

function Line() {
  return (
    <p lang="en" dir="ltr" className="text-xl font-bold sm:text-3xl">
      {LINE.map((word, at) => (
        <span
          key={word}
          className="voice-word"
          style={{ transitionDelay: `${(at / LINE.length) * LASTS + 0.3}s` }}
        >
          {word}{' '}
        </span>
      ))}
    </p>
  );
}

/** A line of Sintel, heard and then written under the picture. */
export function Subtitles() {
  const { target, isSeen } = useSeen<HTMLDivElement>();
  return (
    <Panel
      title={m.home_subtitles_title()}
      body={m.home_subtitles_body()}
      light="#f2685c"
      className="lg:col-span-7"
    >
      <div
        ref={target}
        className={`voice relative mt-8 flex flex-1 flex-col items-center justify-end gap-4 px-4 pb-7 pt-40 text-center sm:pt-56 ${isSeen ? 'voice-heard' : ''}`}
      >
        <img
          src={picture('sintel')}
          alt=""
          width={1400}
          height={597}
          loading="lazy"
          className="voice-film"
        />
        <Voice />
        <Line />
      </div>
    </Panel>
  );
}
