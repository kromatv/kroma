import { useT } from '@kromatv/module-sdk';
import { Box, Row, Select, Switch, Text } from '@kromatv/ui/kit';
import { MetaLine } from './meta-line.component';
import type { MullvadPlaceBody } from './schemas';
import { useMullvadPlaces } from './use-mullvad-places.hook';

const ANY = '';

type PlaceProps = Readonly<{ place: MullvadPlaceBody; onChange: (next: MullvadPlaceBody) => void }>;

/** Where Mullvad takes the tunnel: a country, one of its cities or any, and
 *  whether a rented server will do. */
export function MullvadPlacePicker({ place, onChange }: PlaceProps) {
  const t = useT();
  const { countries, cities, owned, loaded, failed } = useMullvadPlaces(place);
  return (
    <>
      <OwnedOnly place={place} owned={owned} onChange={onChange} />
      <MetaLine color="dangerHover" text={failed ? t('vpn.mullvadPlacesFailed') : null} />
      <Row wrap gap={12}>
        <PlaceSelect
          value={place.country}
          onValueChange={(country) => onChange({ ...place, country, city: null })}
          label={t('vpn.mullvadCountry')}
          placeholder={t(loaded ? 'vpn.mullvadCountry' : 'vpn.mullvadLoadingPlaces')}
          disabled={!loaded}
          options={countries}
        />
        <PlaceSelect
          value={place.city ?? ANY}
          onValueChange={(city) => onChange({ ...place, city: city === ANY ? null : city })}
          label={t('vpn.mullvadCity')}
          placeholder={t('vpn.mullvadAnyCity')}
          disabled={cities.length === 0}
          options={[{ code: ANY, name: t('vpn.mullvadAnyCity') }, ...cities]}
        />
      </Row>
    </>
  );
}

function OwnedOnly({ place, owned, onChange }: PlaceProps & Readonly<{ owned: MullvadPlaceBody }>) {
  const t = useT();
  return (
    <Row between align="center" gap={12}>
      <Box shrink={1} minW={0}>
        <Text variant="label">{t('vpn.mullvadOwnedOnly')}</Text>
        <MetaLine text={t('vpn.mullvadOwnedOnlyHint')} />
      </Box>
      <Switch
        checked={place.ownedOnly}
        onCheckedChange={(wanted) => onChange(wanted ? owned : { ...place, ownedOnly: false })}
        label={t('vpn.mullvadOwnedOnly')}
      />
    </Row>
  );
}

function PlaceSelect({
  options,
  ...select
}: Readonly<{
  options: readonly { code: string; name: string }[];
  value: string;
  onValueChange: (code: string) => void;
  label: string;
  placeholder: string;
  disabled: boolean;
}>) {
  return (
    <Box flex minW={180}>
      <Select.Root {...select}>
        <Select.Trigger block />
        {options.map((one) => (
          <Select.Item key={one.code} value={one.code} label={one.name} />
        ))}
      </Select.Root>
    </Box>
  );
}
