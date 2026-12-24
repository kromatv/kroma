import { useHydrated } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { PanelTitle, Lead } from '#site/components/title.component';
import { exampleWords } from '#site/lib/developers/example';
import { type Frame, frameAt, framesOf } from '#site/lib/developers/save-loop';
import { getLocale } from '#site/lib/i18n';
import { useOnScreen } from '#site/lib/use-on-screen.hook';
import { wantsMotion } from '#site/lib/wants-motion';
import { m } from '#site/paraglide/messages';

const FRAME_MS = 70;

function useFrame(from: string, to: string) {
  const target = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState(0);
  const isSeen = useOnScreen(target);
  const isHydrated = useHydrated();
  const plays = isSeen && isHydrated && wantsMotion();
  const frames = framesOf({ from, to });

  useEffect(() => {
    if (!plays) {
      return undefined;
    }
    const playing = setInterval(() => setFrame((before) => (before + 1) % frames), FRAME_MS);
    return () => clearInterval(playing);
  }, [plays, frames]);

  return { target, now: frameAt({ from, to }, plays ? frame : frames) };
}

function EditedLine({ now }: Readonly<{ now: Frame }>) {
  return (
    <div className="code-window" dir="ltr">
      <div className="code-window-bar">
        <code className="truncate font-mono text-[0.8125rem] font-medium">
          locales/{getLocale()}.json
        </code>
        <span className={now.isShown ? 'dev-saved dev-saved-now' : 'dev-saved'}>
          {m.dev_save_saved()}
        </span>
      </div>
      <pre className="code-window-text">
        <code>
          <span className="code-line">
            <span className="code-flag">{'"page.title"'}</span>:{' '}
            <span className="code-string">{`"${exampleWords('page.title')}"`}</span>,
          </span>
          <span className="code-line dev-line-edited">
            <span className="code-flag">{'"page.pick"'}</span>:{' '}
            <span className="code-string">{`"${now.text}`}</span>
            {now.isWriting && <span className="code-caret" aria-hidden />}
            <span className="code-string">&quot;</span>,
          </span>
        </code>
      </pre>
    </div>
  );
}

/** A line of the module changes on one side, and KROMA follows on the other. */
export function SaveLoop() {
  const from = exampleWords('page.pick');
  const to = m.dev_save_words();
  const { target, now } = useFrame(from, to);
  return (
    <div ref={target} className="mt-20 grid items-center gap-x-20 gap-y-10 lg:grid-cols-2">
      <div>
        <PanelTitle>{m.dev_save_title()}</PanelTitle>
        <Lead className="mt-4">{m.dev_save_body()}</Lead>
      </div>
      <div className="dev-save" aria-hidden>
        <EditedLine now={now} />
        <div className="dev-save-page">
          <p className="dev-app-title">{exampleWords('page.title')}</p>
          <span className="dev-app-button dev-app-button-main">{now.isShown ? to : from}</span>
        </div>
      </div>
    </div>
  );
}
