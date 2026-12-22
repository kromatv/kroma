import { listOf, modulePlaces, nameAmong } from '@kromatv/admin';
import { moduleWords } from '@kromatv/core';
import type { MessageKey, Translate } from '@kromatv/i18n';
import { useFormat, useLocale, useT } from '@kromatv/ui';
import { offerReach } from '#web/features/setup/module-offer-words';
import { type Offer, type OfferState, pickedBytes } from '#web/features/setup/module-offers';
import { useOffers } from '#web/features/setup/modules/use-offers.hook';

const STATE_LINE: Partial<Record<OfferState, MessageKey>> = {
  installed: 'setup.modulesInstalled',
  leaving: 'setup.modulesLeaving',
  installing: 'setup.modulesInstalling',
};

type ListKey = 'setup.modulesReaches' | 'admin.modulePlaces.appearsIn';

function listLine(key: ListKey, names: readonly string[], t: Translate): string[] {
  return names.length > 0 ? [t(key, { list: listOf(names, t) })] : [];
}

/** Where the offer stands, or for one the server does not hold, what it
 * downloads and what installs with it. */
export function useOfferFacts(offer: Offer, state: OfferState): string {
  const t = useT();
  const fmt = useFormat();
  const locale = useLocale();
  const line = STATE_LINE[state];
  if (line) {
    return t(line);
  }
  const size = fmt.bytes(pickedBytes([offer], [String(offer.module.id)]));
  const names = offer.needs.map((needed) => moduleWords(needed, locale).name).join(', ');
  return names ? `${size} · ${t('setup.modulesNeeds', { names })}` : size;
}

/** What the offer may reach and where it will appear, a line for each that
 * has something to say. */
export function useOfferNotes(offer: Offer): string[] {
  const t = useT();
  const nameOf = nameAmong(useOffers().data?.modules ?? [], useLocale());
  const places = modulePlaces(offer.module, { t, nameOf }).map(({ label }) => label);
  return [
    ...listLine('setup.modulesReaches', offerReach(offer, t), t),
    ...listLine('admin.modulePlaces.appearsIn', places, t),
  ];
}
