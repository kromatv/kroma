// Vite's half of `stories.ts`. `import.meta.glob` is matched as text: a constant for the pattern
// is no longer a glob. The story globs are not `eager`, so a component's module comes when a
// reader opens it.

import { STORY_CODE } from 'virtual:kroma-story-code';
import { discoverPagesVite, indexVite, withPageHistory } from '@kromatv/workbench';

export const STORIES = indexVite({
  modules: import.meta.glob('#ui/**/*.{story.mdx,demo.tsx}'),
  sources: import.meta.glob<string>('#ui/**/*.demo.tsx', { query: '?raw', import: 'default' }),
  codes: STORY_CODE,
  props: () => import('virtual:kroma-props').then((module) => module.PROPS),
});

export const PAGES = withPageHistory(
  discoverPagesVite(import.meta.glob('./guides/*.page.mdx', { eager: true })),
);
