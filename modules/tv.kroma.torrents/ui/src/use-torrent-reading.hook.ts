import { useAcquisitionApi } from '@kromatv/module-acquisition/api';
import type { TorrentAnalysis } from '@kromatv/module-acquisition/schemas';
import { apiErrorText, useT } from '@kromatv/module-sdk';
import { useState } from 'react';
import type { ContentsSelection } from './contents-files';
import { joinsSwarm } from './protocol';
import type { ReleaseSource } from './release-source';
import { useLatestAnswer } from './use-latest-answer.hook';

const NOTHING: ReadonlySet<number> = new Set();

const videosIn = ({ files }: TorrentAnalysis) =>
  new Set(files.filter((file) => file.isVideo).map((file) => file.index));

export interface TorrentReading {
  analysis: TorrentAnalysis | null;
  analyzing: boolean;
  error: string | null;
}

const UNREAD: TorrentReading = { analysis: null, analyzing: false, error: null };

/** What the files of a release say. `read` asks for them, or only forgets the
 *  last ones for a release that has no files to ask about; every video starts
 *  out selected. */
export function useTorrentReading(onRead: (analysis: TorrentAnalysis) => void) {
  const t = useT();
  const acquisition = useAcquisitionApi();
  const { latest, forget } = useLatestAnswer();
  const [reading, setReading] = useState(UNREAD);
  const [selected, setSelected] = useState(NOTHING);

  const keep = (analysis: TorrentAnalysis) => {
    setReading({ ...UNREAD, analysis });
    setSelected(videosIn(analysis));
    onRead(analysis);
  };
  const fail = (error: unknown) =>
    setReading({ ...UNREAD, error: apiErrorText(error, t('manual.analyzeFailed')) });

  const read = (source: ReleaseSource) => {
    const readable = joinsSwarm(source) && source.magnet !== '';
    setReading({ ...UNREAD, analyzing: readable });
    if (readable) {
      void latest(acquisition.analyze(source.magnet)).then(keep).catch(fail);
    } else {
      forget();
    }
  };

  const selection: ContentsSelection = { selected, onSelectedChange: setSelected };
  return { reading, selection, read };
}
