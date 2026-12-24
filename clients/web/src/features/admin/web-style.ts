import { style } from '@kromatv/ui/kit';
import { safeAreaTop } from '#web/shared/lib/layout/safe-area';

export const ADMIN_SCROLLER = style({ flex: true, minWidth: 0 });

export const ADMIN_SCROLLER_CONTENT = style({ flexGrow: 1 });

export const ADMIN_BAR_TOP = style(safeAreaTop(10));
