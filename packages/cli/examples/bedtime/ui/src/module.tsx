import { defineModule } from '@kromatv/sdk';
import { lazy } from 'react';

export default defineModule({
  pages: [
    {
      path: 'bedtime',
      component: lazy(() => import('./bedtime-page')),
      nav: {
        label: 'nav.bedtime',
        icon: 'bed',
        section: 'library',
      },
    },
  ],
});
