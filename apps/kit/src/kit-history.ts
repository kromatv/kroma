// Metro has no build-time reader, so a native workbench has no history. Vite's half is
// kit-history.web.ts.

import type { KitHistory } from '@kromatv/workbench';

export const HISTORY: KitHistory | undefined = undefined;
