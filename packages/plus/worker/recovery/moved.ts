import { matchLocale } from '@kromatv/i18n/locales';
import { z } from 'zod';
import type { Till } from '../billing/till';
import { movedLetter } from '../mail/letter';
import type { Postman } from '../mail/postman';
import { Lang } from '../mail/words';

const Payer = z.object({
  email: z.string().nullish(),
  preferred_locales: z.array(z.string()).catch([]),
});

function langOf(tags: readonly string[]): Lang {
  for (const tag of tags) {
    const lang = matchLocale(Lang.options, tag);
    if (lang) {
      return lang;
    }
  }
  return 'en';
}

/** Writes to whoever paid as `customer` that their licence went to another server, and how to take
 *  it back. Somebody else's use of a key is then never silent. */
export async function tellBuyer(
  { stripe, site }: Pick<Till, 'stripe' | 'site'>,
  post: Postman,
  customer: string,
): Promise<void> {
  const { email, preferred_locales: tags } = await stripe({
    method: 'GET',
    path: `/customers/${customer}`,
    schema: Payer,
  });
  if (email) {
    await post(email, movedLetter(langOf(tags), `${site}/recover`));
  }
}
