import { useAcquisitionApi } from '@kromatv/module-acquisition/api';
import type { TorrentAnalysis } from '@kromatv/module-acquisition/schemas';
import { apiErrorText, useT } from '@kromatv/module-sdk';
import { useState } from 'react';
import type { ContentsSelection } from './contents-files';
import { joinsSwarm } from './protocol';
import type { ReleaseSource } from './release-source';

const NOTHING: ReadonlySet<number> = new Set();

const videosIn = ({ files }: TorrentAnalysis) =>
  new Set(files.filter((file) => file.isVideo).map((file) => file.index));

export interface TorrentReading {
  analysis: TorrentAnalysis | null;
  analyzing: boolean;
  error: string | null;
}

/** What the files of a release say. `read` asks for them, or only forgets the
 *  last ones for a release that has no files to ask about; every video starts
 *  out selected. */
export function useTorrentReading(onRead: (analysis: TorrentAnalysis) => void) {
  const t = useT();
  const acquisition = useAcquisitionApi();
  const [analysis, setAnalysis] = useState<TorrentAnalysis | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState(NOTHING);

  const keep = (found: TorrentAnalysis) => {
    setAnalysis(found);
    setSelected(videosIn(found));
    onRead(found);
  };

  const read = (source: ReleaseSource) => {
    setAnalysis(null);
    setError(null);
    if (!joinsSwarm(source) || !source.magnet) {
      return;
    }
    setAnalyzing(true);
    void acquisition
      .analyze(source.magnet)
      .then(keep)
      .catch((e: unknown) => setError(apiErrorText(e, t('manual.analyzeFailed'))))
      .finally(() => setAnalyzing(false));
  };

  const reading: TorrentReading = { analysis, analyzing, error };
  const selection: ContentsSelection = { selected, onSelectedChange: setSelected };
  return { reading, selection, read };
}
