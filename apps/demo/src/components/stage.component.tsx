import { useRef, useState } from 'react';
import { Bar } from '#demo/components/bar.component';
import { CLIENTS, clientOf, HOME, pageOf } from '#demo/lib/place';
import { watchUse } from '#demo/lib/use';
import { useShownPage } from '#demo/lib/use-shown-page.hook';
import type { Language } from '#demo/lib/words';

function settle(page: Window | null | undefined): void {
  if (page) {
    watchUse(page);
    page.focus();
  }
}

export interface StageProps {
  isWatchOnly: boolean;
  t: Language['t'];
  onAgain: () => void;
}

/** The app the visitor chose, as its server gives it, under the demo's bar. */
export function Stage({ isWatchOnly, t, onAgain }: Readonly<StageProps>) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [first] = useState(() => (isWatchOnly ? HOME.tv : pageOf(location.href)));
  const client = clientOf(useShownPage(frame, first));

  return (
    <div className="flex h-dvh flex-col">
      <Bar
        client={client}
        offered={isWatchOnly ? ['tv'] : CLIENTS}
        t={t}
        onChoose={(chosen) => frame.current?.contentWindow?.location.assign(HOME[chosen])}
        onAgain={onAgain}
      />
      {isWatchOnly && <WatchOnly t={t} />}
      {/* oxlint-disable-next-line react/iframe-missing-sandbox -- the page is KROMA's own, from this very origin */}
      <iframe
        ref={frame}
        src={first}
        title={t(client)}
        onLoad={() => settle(frame.current?.contentWindow)}
        allow="autoplay; fullscreen; picture-in-picture; clipboard-write"
        className="min-h-0 w-full flex-1 border-0"
      />
    </div>
  );
}

function WatchOnly({ t }: Readonly<Pick<StageProps, 't'>>) {
  return (
    <output className="block bg-surface px-4 py-2 text-center text-muted text-sm">
      {t('watch_only')}
    </output>
  );
}
