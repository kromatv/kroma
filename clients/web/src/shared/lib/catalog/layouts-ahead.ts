import { loadSession } from '@kromatv/client/accounts';
import { homeLayouts } from '@kromatv/core';
import { HOME_LAYOUTS } from '#web/shared/lib/catalog/home-layouts';

/** The layouts the home is asked for before there is a page to read the account from. */
export const layoutsAhead = () => homeLayouts(HOME_LAYOUTS, loadSession()?.user.flags);
