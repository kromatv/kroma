import { useState } from 'react';

interface ReleasePick {
  version: number;
  row: number;
  pickVersion: (version: number) => void;
  pickRow: (row: number) => void;
}

/** The version and the row of it the focus is on, by place. Another version
 * starts on its first row. */
export function useReleasePick(): ReleasePick {
  const [picked, setPicked] = useState({ version: 0, row: 0 });
  const pickVersion = (version: number) =>
    setPicked((current) => (current.version === version ? current : { version, row: 0 }));
  const pickRow = (row: number) =>
    setPicked((current) => (current.row === row ? current : { ...current, row }));
  return { ...picked, pickVersion, pickRow };
}
