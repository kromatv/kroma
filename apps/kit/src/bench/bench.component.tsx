import { I18nProvider } from '@kromatv/ui';
import { FocusScope, KitProvider, OverlayHost } from '@kromatv/ui/kit';
import { useEffect, useState } from 'react';
import type { BenchReport } from './report';
import { type Draw, runBench } from './run';
import type { Scene } from './scenes';
import { Stage } from './stage.component';

interface KitBenchProps {
  scenes: readonly Scene[];
  /** Lays the page out now, on a target that would otherwise do it later. */
  layOut: () => void;
  onReport: (report: BenchReport) => void;
}

/** Mounts every scene in turn and reports what each one cost. The same bench on
 *  a browser, a phone and a television. */
export function KitBench({ scenes, layOut, onReport }: Readonly<KitBenchProps>) {
  const [draw, setDraw] = useState<Draw | null>(null);
  useEffect(() => {
    void runBench({ draw: setDraw, layOut }, scenes).then(onReport);
  }, [scenes, layOut, onReport]);
  return (
    <KitProvider config={{ remote: false }}>
      <I18nProvider locale="en">
        <OverlayHost>
          <FocusScope>
            <Stage draw={draw} />
          </FocusScope>
        </OverlayHost>
      </I18nProvider>
    </KitProvider>
  );
}
