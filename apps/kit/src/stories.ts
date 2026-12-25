// Metro's half of `stories.web.ts`: it hands no module its own text, so a demo has no code panel,
// and `require.context` bundles every match, so nothing is lazy.

import {
  discoverMetro,
  discoverPagesMetro,
  storyEntries,
  withPageHistory,
} from '@kromatv/workbench';

declare const require: {
  context(
    directory: string,
    useSubdirectories: boolean,
    regExp: RegExp,
  ): { keys(): string[]; <T>(id: string): T };
};

export const STORIES = storyEntries(
  discoverMetro(require.context('../../../packages/ui/src', true, /\.demo\.tsx$|\.story\.mdx$/)),
);

export const PAGES = withPageHistory(
  discoverPagesMetro(require.context('./guides', true, /\.page\.mdx$/)),
);
