import { usePoll } from '@kromatv/module-sdk';
import { useVpnApi } from './api.hook';
import type { MullvadCountry, MullvadPlaceBody } from './schemas';

const POLL_MS = 60 * 60 * 1000;

function ownedPlaces(countries: readonly MullvadCountry[]): MullvadCountry[] {
  return countries
    .filter((country) => country.owned)
    .map(({ code, name, owned, cities }) => ({
      code,
      name,
      owned,
      cities: cities.filter((city) => city.owned),
    }));
}

/** The countries Mullvad serves and the cities of the picked one, without the
 *  rented servers when only owned ones are wanted. */
export function useMullvadPlaces({ country, ownedOnly }: MullvadPlaceBody) {
  const vpn = useVpnApi();
  const { data, failed } = usePoll(
    ['admin', 'vpn', 'mullvad', 'locations'],
    () => vpn.mullvadLocations(),
    POLL_MS,
  );
  const all = data?.countries ?? [];
  const countries = ownedOnly ? ownedPlaces(all) : all;
  const cities = countries.find((one) => one.code === country)?.cities ?? [];
  return { countries, cities, loaded: data !== null, failed };
}
