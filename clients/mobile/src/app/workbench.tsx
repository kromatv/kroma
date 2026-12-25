// `memoryRouter`: Expo Router owns the history, and two routers writing one send Back nowhere.

import { KROMA_WORKBENCH } from '@kromatv/ui/workbench-config';
import { type Context, defineWorkbench, discoverMetro, memoryRouter } from '@kromatv/workbench';

// Metro's `require.context` exists in the bundler only.
declare const require: {
  context(directory: string, useSubdirectories: boolean, regExp: RegExp): Context;
};

const STORIES = discoverMetro(
  require.context('../../../../packages/ui/src', true, /\.demo\.tsx$|\.story\.mdx$/),
);

export default defineWorkbench({ ...KROMA_WORKBENCH, stories: STORIES, router: memoryRouter() });
