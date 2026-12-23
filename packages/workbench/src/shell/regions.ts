import type { WorkbenchLayout } from '../layout';

interface Regions {
  list: WorkbenchLayout['nav'] | 'hidden';
  inspector: WorkbenchLayout['panel'] | 'hidden';
}

interface Stage {
  full: boolean;
  inspectable: boolean;
}

/** Where the component list and the inspector go around the stage. */
function regionsFor(layout: WorkbenchLayout, { full, inspectable }: Stage): Regions {
  if (full) {
    return { list: 'hidden', inspector: 'hidden' };
  }
  return { list: layout.nav, inspector: inspectable ? layout.panel : 'hidden' };
}

export type { Regions };
export { regionsFor };
