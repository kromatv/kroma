import { useAcquisitionApi } from '@kromatv/module-acquisition/api';
import { apiErrorText, useAsyncAction, useT } from '@kromatv/module-sdk';
import { useState } from 'react';
import { targetNamedBy, UNSETTLED_TARGET } from './grab-target';
import { manualAddBody } from './manual-add-body';
import { detect, onlyFilesOf } from './manual-grab-content';
import type { ReleaseSource } from './release-source';
import { useTorrentReading } from './use-torrent-reading.hook';

/** A manual add from its release to the queue. `take` settles the release and
 *  moves to the title, which a title already picked survives; `onAdded` runs
 *  once the server queued it. */
export function useManualGrab(onAdded: () => void) {
  const t = useT();
  const acquisition = useAcquisitionApi();
  const { busy, error, run } = useAsyncAction();
  const [step, setStep] = useState('source');
  const [source, setSource] = useState<ReleaseSource | null>(null);
  const [target, setTarget] = useState(UNSETTLED_TARGET);
  const { reading, selection, read } = useTorrentReading((analysis) =>
    setTarget((current) => ({ ...current, ...detect(analysis) })),
  );

  const take = (picked: ReleaseSource) => {
    setSource(picked);
    setTarget((current) => (current.tmdbId ? current : targetNamedBy(picked)));
    setStep('target');
    read(picked);
  };

  const queue = async () => {
    if (source) {
      const onlyFiles = onlyFilesOf(reading.analysis, selection.selected);
      await acquisition.add(manualAddBody(source, target, onlyFiles));
      onAdded();
    }
  };
  const add = () => run(queue, (e) => apiErrorText(e, t('manual.addFailed')));

  const flow = { step, setStep, source, take, target, setTarget };
  return { ...flow, reading, selection, read, add, busy, error };
}

export type ManualGrab = ReturnType<typeof useManualGrab>;
