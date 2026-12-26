import { z } from 'zod';

/** The shelves a store puts modules on, in the order it shows them. */
export const MODULE_CATEGORIES = [
  'playback',
  'library',
  'downloads',
  'devices',
  'network',
  'migration',
] as const;

/** The shelf a module belongs on. */
export const ModuleCategory = z.enum(MODULE_CATEGORIES);
export type ModuleCategory = z.infer<typeof ModuleCategory>;

/** An address a store may open in a browser. */
export const WebAddress = z
  .string()
  .max(2000)
  .regex(/^https:\/\/[^\s/]+(\/\S*)?$/, 'not an https address');
