import { type CatalogSet, REPO, workspace } from '@kromatv/i18n-tools';

/**
 * The sets the running app renders: its own, which the workspace lists first.
 * Every other set is another app's, the website's among them, and is neither
 * counted nor written from the panel.
 */
export const appSets = (root: string = REPO): CatalogSet[] => workspace(root).slice(0, 1);
