import { requireOptionalNativeModule } from 'expo';
import type { NativeWidgets, WidgetStore } from './widget-store';
import { widgetStore } from './widget-store';

const native = requireOptionalNativeModule<NativeWidgets>('KromaWidgets');

/** The widgets of this binary, or null in one built without them (Expo Go, the
 * web, a build whose config plugin list leaves them out). */
export const widgets: WidgetStore | null = native ? widgetStore(native) : null;
