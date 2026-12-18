import type { WidgetDefinition } from '@kromatv/widgets';
import { continueWidget } from './continue.widget';
import type { Catalogs } from './gallery-text';

export type { Catalogs } from './gallery-text';

/** Every widget the app offers, for the build to compile: nothing here runs in
 * the app, so it reaches no runtime package. */
export function widgetTemplates(catalogs: Catalogs): WidgetDefinition[] {
  return [continueWidget(catalogs)];
}
