import { defineModule } from '@kromatv/module-sdk';
import { lazy } from 'react';

const lightsModule = defineModule({
  pages: [
    {
      path: 'lights',
      component: lazy(() => import('./lights-page.component')),
      nav: { label: 'nav.lights', icon: 'lights', section: 'system', requires: 'settings.manage' },
    },
  ],
});

export default lightsModule;
