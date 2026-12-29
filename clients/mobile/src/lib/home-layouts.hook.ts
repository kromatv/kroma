import { homeLayouts } from '@kromatv/core';
import { useFlagValues } from '@kromatv/core/react';
import { HOME_LAYOUTS } from './home-sections';

/** The layouts this app asks the server for, the new ones only where the viewer has them. */
export const useHomeLayouts = () => homeLayouts(HOME_LAYOUTS, useFlagValues());
