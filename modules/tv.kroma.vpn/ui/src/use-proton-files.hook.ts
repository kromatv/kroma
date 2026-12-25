import { useState } from 'react';
import { readWireGuard, type WireGuardFile } from './wireguard-file';

export interface DroppedFile extends WireGuardFile {
  name: string;
  text: string;
}

async function read(file: File): Promise<DroppedFile> {
  const text = await file.text();
  return { name: file.name, text, ...readWireGuard(text) };
}

/** The WireGuard files last dropped. They are `valid` when every one of them is
 *  a config, and `refused` once a drop held something that is not. */
export function useProtonFiles() {
  const [files, setFiles] = useState<readonly DroppedFile[]>([]);
  const [refused, setRefused] = useState(false);
  const allValid = files.every((one) => one.valid);

  const take = async (picked: readonly File[]) => {
    setRefused(false);
    const dropped = await Promise.all(picked.map(read));
    setFiles(dropped);
    if (dropped.some((one) => !one.valid)) {
      setRefused(true);
    }
  };

  return {
    files,
    valid: files.length > 0 && allValid,
    refused,
    take,
    refuse: () => setRefused(true),
  };
}
