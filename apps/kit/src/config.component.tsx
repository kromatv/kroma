// Metro's half of `config.component.web.tsx`: a phone has no address bar to write to.

import { KROMA_WORKBENCH } from '@kromatv/ui/workbench-config';
import { defineWorkbench, memoryRouter } from '@kromatv/workbench';
import { BuildStamp } from './build-stamp.component';
import { SOURCE } from './source';
import { PAGES, STORIES } from './stories';

export const Kit = defineWorkbench({
  ...KROMA_WORKBENCH,
  stories: STORIES,
  pages: PAGES,
  router: memoryRouter(),
  source: SOURCE,
  footer: <BuildStamp />,
});
