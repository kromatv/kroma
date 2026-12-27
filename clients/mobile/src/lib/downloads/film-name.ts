import type { MediaItem } from '@kromatv/client/media';
import { continueLabel } from '@kromatv/core';

// Three bytes a character in Japanese or Korean, and a file name holds 255.
const LONGEST = 80;

function safe(text: string): string {
  return text
    .replaceAll(/[*?"<>]/g, '')
    .replaceAll(/\s+/g, ' ')
    .replaceAll(/ ?: /g, ' - ')
    .replaceAll(/[:/\\|]/g, '-')
    .replace(/^[. ]+/, '');
}

function wordsOf(item: MediaItem): string {
  const { title, detail } = continueLabel(item);
  const end =
    item.kind === 'episode' ? [detail, item.episodeTitle] : [item.year && `(${item.year})`];
  return [title, ...end].filter(Boolean).join(' ');
}

/** What a title's file is called where the person reads it: "Heat (1995)",
 *  "Severance S01E02 Half Loop". */
export function filmName(item: MediaItem): string {
  return (
    Array.from(safe(wordsOf(item)))
      .slice(0, LONGEST)
      .join('')
      .trim() || item.id
  );
}
