import type { Letter } from '../mail/letter';
import type { Address } from './look-store';

/** The letter that tells whoever runs the service that a licence was stopped, and where to look
 *  before it is let go or not. */
export function stoppedLetter({ licence, host }: Address, operator: string): Letter {
  return {
    lang: 'en',
    subject: `Relay stopped for ${licence}`,
    body: `Something other than KROMA answered at https://${host} two days in a row, so the relay no longer carries this licence.`,
    action: 'Open the licences',
    ways: [{ href: operator }],
    closing: [
      'Open the address before you write to its owner. To carry it again, lift the block on the page above.',
    ],
  };
}
