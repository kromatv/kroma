import { type Cue, parseVtt } from '@kromatv/core';
import { readText } from './read-text';

/** The cues of a WebVTT file. Rejects when the file is refused, too large to be
 * a subtitle track, or holds no cue. */
export async function readCues(url: string): Promise<Cue[]> {
  const cues = parseVtt(await readText(url));
  if (cues.length === 0) {
    throw new Error('empty track');
  }
  return cues;
}
