import type { Story } from '@kromatv/workbench/story';
import type { ReactNode } from 'react';

/** One thing the bench mounts: a story as its page opens it. */
export interface Scene {
  readonly id: string;
  readonly render: () => ReactNode;
}

type Previewed = Pick<Story, 'id' | 'args' | 'render'>;

/** The previews of `stories`, or the ones whose id contains a word of `only`,
 *  a list with commas. */
export function scenesOf(stories: readonly Previewed[], only: string): Scene[] {
  const words = only.toLowerCase().split(',').filter(Boolean);
  return stories
    .filter(({ id }) => words.length === 0 || words.some((word) => id.includes(word)))
    .map((story) => ({ id: story.id, render: () => story.render(story.args) }));
}
