import { countryName } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/module-sdk';
import { Field, Select } from '@kromatv/ui/kit';
import { type Place, useSettle, type Whereabouts } from './api.gen';
import { PROBLEM } from './plus-problem';
import { useAsked } from './use-asked.hook';

const BEST = 'best';
const FEWEST_TO_CHOOSE = 2;

const stay = () => undefined;

/** Where this server's relays are, for its owner to change once there are several places. */
export function PlusRelayPlace({ place }: Readonly<{ place?: Whereabouts | null }>) {
  return place && place.open.length >= FEWEST_TO_CHOOSE ? <PlaceField place={place} /> : null;
}

function PlaceField({ place: { chosen, at, open } }: Readonly<{ place: Whereabouts }>) {
  const t = useT();
  const nameOf = usePlaceName();
  const { run, busy } = useSettle();
  const { problem, tell } = useAsked(stay);
  const now = open.find(({ id }) => id === at);
  const label = t('admin.plusPlace');
  const best = now && !chosen ? t('admin.plusPlaceBest', { place: nameOf(now) }) : null;
  return (
    <Field.Root label={label} error={problem ? t(PROBLEM[problem]) : undefined}>
      <Select.Root
        label={label}
        value={chosen ?? BEST}
        onValueChange={(next) => void tell(run({ place: next === BEST ? null : next }))}
        disabled={busy}
      >
        <Select.Trigger>
          <Select.Value />
        </Select.Trigger>
        <Select.Item value={BEST} label={best ?? t('admin.optionAuto')} />
        {open.map((one) => (
          <Select.Item key={one.id} value={one.id} label={nameOf(one)} />
        ))}
      </Select.Root>
      <Field.Hint>{t('admin.plusPlaceHint')}</Field.Hint>
    </Field.Root>
  );
}

function usePlaceName() {
  const locale = useLocale();
  return ({ country, city }: Place) =>
    [countryName(country, locale), city].filter(Boolean).join(', ');
}
