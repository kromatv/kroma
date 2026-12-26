import { KromaIntro } from '@kromatv/ui/intro';
import { ThemeProvider } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import { appEntry } from '#mobile/lib/offline/app-entry';
import { useKeptReadsReady } from '#mobile/lib/offline/offline';
import { useQuiet } from '#mobile/lib/quiet.hook';
import { useSession } from '#mobile/lib/session';
import { MOBILE } from '#mobile/lib/theme';

/**
 * The brand film over the app, once per launch. It opens onto the first page once that is drawn.
 * `onShown` says that there is something to see, so the splash screen can go: the film, or the app
 * where the film cannot play.
 */
export function BrandIntro({ onShown }: Readonly<{ onShown: () => void }>) {
  const [isDone, setIsDone] = useState(false);
  const { status } = useSession();
  const isAppShown = isDone && status !== 'booting';
  const entry = appEntry({ status, keptReadsReady: useKeptReadsReady() });
  const isAppReady = useQuiet({ isOpen: entry !== 'wait' });

  useEffect(() => {
    if (isAppShown) {
      onShown();
    }
  }, [isAppShown, onShown]);

  return isDone ? null : (
    <ThemeProvider theme={MOBILE}>
      <KromaIntro isAppReady={isAppReady} onBegin={onShown} onDone={() => setIsDone(true)} />
    </ThemeProvider>
  );
}
