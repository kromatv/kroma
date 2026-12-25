import { defineModule } from '@kromatv/module-sdk';
import { lazy } from 'react';

const cleanupModule = defineModule({
  pages: [
    {
      path: 'cleanup',
      component: lazy(() => import('./cleanup-page.component')),
      nav: {
        label: 'nav.cleanup',
        icon: 'recycle',
        section: 'media',
        requires: 'settings.manage',
      },
    },
  ],
});

export default cleanupModule;
