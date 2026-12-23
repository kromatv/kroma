import { type Cue, parseVtt } from '@kromatv/core';

const MAX_VTT_BYTES = 8 * 1024 * 1024;

/** The cues of a WebVTT file. Rejects when the file is refused, too large to be
 * a subtitle track, or holds no cue. */
export async function readCues(url: string): Promise<Cue[]> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(String(response.status));
  }
  if (Number(response.headers.get('content-length')) > MAX_VTT_BYTES) {
    throw new Error('track too large');
  }
  const raw = await response.text();
  if (raw.length > MAX_VTT_BYTES) {
    throw new Error('track too large');
  }
  const cues = parseVtt(raw);
  if (cues.length === 0) {
    throw new Error('empty track');
  }
  return cues;
}
