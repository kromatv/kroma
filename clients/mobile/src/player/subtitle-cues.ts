import { activeCueText, type Cue, parseVtt } from '@kromatv/core';
import * as FileSystem from 'expo-file-system/legacy';

const MAX_VTT_BYTES = 8 * 1024 * 1024;

// A sidecar on the device is a file:// address, which React Native's fetch
// cannot read.
async function readText(url: string): Promise<string> {
  if (url.startsWith('file:')) {
    return FileSystem.readAsStringAsync(url);
  }
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(String(response.status));
  }
  return response.text();
}

/** The cues of the WebVTT at `url`. Rejects when it cannot be read, is over
 * 8 MiB or holds no cue. */
export async function readCues(url: string): Promise<Cue[]> {
  const raw = await readText(url);
  const cues = raw.length > MAX_VTT_BYTES ? [] : parseVtt(raw);
  if (cues.length === 0) {
    throw new Error('no cue to show');
  }
  return cues;
}

/** Reads the line to show at a clock in seconds, '' between two lines. It
 * remembers where it was, so keep one for as long as `cues` play. */
export function cueReader(cues: Cue[] | null): (absSec: number) => string {
  let last = 0;
  return (absSec) => {
    const { text, index } = activeCueText(cues ?? [], absSec, last);
    last = index;
    return text;
  };
}
