import { defineModule } from '@kromatv/sdk';
import { lazy } from 'react';

export default defineModule({
  pages: [
    {
      path: 'diary',
      component: lazy(() => import('./diary-page')),
      nav: {
        label: 'nav.diary',
        icon: 'notebook',
        section: 'library',
      },
    },
  ],
});
