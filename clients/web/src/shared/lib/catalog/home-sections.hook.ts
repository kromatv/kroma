import { homeLayouts } from '@kromatv/core';
import { useFlagValues } from '@kromatv/core/react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { HOME_LAYOUTS } from '#web/shared/lib/catalog/home-layouts';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** The home as the server lays it out, the new layouts only where the viewer has them. */
export function useHomeSections() {
  const { userQueries } = useWebRuntime().queries;
  return useSuspenseQuery(userQueries.home(homeLayouts(HOME_LAYOUTS, useFlagValues()))).data;
}
