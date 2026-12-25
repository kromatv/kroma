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

function amongOwned(all: readonly MullvadCountry[], place: MullvadPlaceBody): MullvadPlaceBody {
  const country = ownedPlaces(all).find((one) => one.code === place.country);
  const city = country?.cities.find((one) => one.code === place.city);
  return { country: country?.code ?? '', city: city?.code ?? null, ownedOnly: true };
}

/** The countries Mullvad serves and the cities of the picked one, without the
 *  rented servers when only owned ones are wanted. `owned` is what is left of
 *  the place once they are. */
export function useMullvadPlaces(place: MullvadPlaceBody) {
  const vpn = useVpnApi();
  const { data, failed } = usePoll(
    ['admin', 'vpn', 'mullvad', 'locations'],
    () => vpn.mullvadLocations(),
    POLL_MS,
  );
  const all = data?.countries ?? [];
  const countries = place.ownedOnly ? ownedPlaces(all) : all;
  const cities = countries.find((one) => one.code === place.country)?.cities ?? [];
  const owned = data ? amongOwned(all, place) : { ...place, ownedOnly: true };
  return { countries, cities, owned, loaded: data !== null, failed };
}
