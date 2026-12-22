import { useQuery } from '@tanstack/react-query';
import { OFFERS_QUERY } from '#web/features/setup/module-offers';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

/** The catalog the offers are read from. */
export function useOffers() {
  const { moduleApi } = useWebRuntime();
  return useQuery({ queryKey: OFFERS_QUERY, queryFn: () => moduleApi.fetchStoreCatalog() });
}
