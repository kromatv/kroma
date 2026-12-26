import { requireOptionalNativeModule } from 'expo';
import type { ActivityStore, NativeActivities } from './activity-store';
import { activityStore } from './activity-store';

export type { ActivityStore } from './activity-store';
export type { ActivityLabels, LiveActivity, PicturedActivity } from './activity';

const native = requireOptionalNativeModule<NativeActivities>('KromaActivities');

/** The Live Activities of this binary, or null where there are none (Android, the
 * web, Expo Go). */
export const activities: ActivityStore | null = native ? activityStore(native) : null;
