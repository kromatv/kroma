import { defineModule } from '@kromatv/sdk';
import { lazy } from 'react';

export default defineModule({
  pages: [
    {
      path: 'tonight',
      component: lazy(() => import('./tonight-page')),
      nav: {
        label: 'nav.tonight',
        icon: 'moon',
        section: 'library',
      },
    },
  ],
});
