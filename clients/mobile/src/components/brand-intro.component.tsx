import { KromaIntro } from '@kromatv/ui/intro';
import { ThemeProvider } from '@kromatv/ui/kit';
import { useState } from 'react';
import { appEntry } from '#mobile/lib/offline/app-entry';
import { useKeptReadsReady } from '#mobile/lib/offline/offline';
import { useQuiet } from '#mobile/lib/quiet.hook';
import { useSession } from '#mobile/lib/session';
import { MOBILE } from '#mobile/lib/theme';

/** The brand film over the app, once per launch. It opens onto the first page once that is drawn. */
export function BrandIntro({ onBegin }: Readonly<{ onBegin: () => void }>) {
  const [isDone, setIsDone] = useState(false);
  const { status } = useSession();
  const entry = appEntry({ status, keptReadsReady: useKeptReadsReady() });
  const isAppReady = useQuiet({ isOpen: entry !== 'wait' });
  return isDone ? null : (
    <ThemeProvider theme={MOBILE}>
      <KromaIntro isAppReady={isAppReady} onBegin={onBegin} onDone={() => setIsDone(true)} />
    </ThemeProvider>
  );
}
