import { type Cue, parseVtt } from '@kromatv/core';
import * as FileSystem from 'expo-file-system/legacy';

const MAX_VTT_BYTES = 8 * 1024 * 1024;

/** The text at `url`, a file of the phone included, which React Native's fetch
 * cannot read. */
export async function readText(url: string): Promise<string> {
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
