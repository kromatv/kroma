import type { Letter } from '../mail/letter';

/** What happened to a relay, and what whoever runs KROMA+ has to know about it. */
const NEWS = {
  made: {
    subject: 'A server was rented for the relay',
    body: 'has a server of its own at Hetzner now, because the relays were nearly sold out or busy. It costs about 7 EUR a month, and servers find it by themselves.',
  },
  refused: {
    subject: 'No server for the relay',
    body: 'could not be set up at Hetzner. Tried again in a day. Plans the other relays have no room for are not sold meanwhile.',
  },
  stillborn: {
    subject: 'A new relay never answered',
    body: 'was set up and did not report within half an hour, so its server was given back. Tried again in a day.',
  },
  silent: {
    subject: 'A relay fell silent',
    body: 'has not reported for ten minutes. Visitors are led to the others, if there are any.',
  },
} as const;
export type News = keyof typeof NEWS;

/** What is written to whoever runs KROMA+ when `news` happened to `relay`. `why` is what the
 *  machine said about it. */
export function fleetLetter(
  { news, relay, why }: { news: News; relay: string; why?: string },
  operator: string,
): Letter {
  const { subject, body } = NEWS[news];
  return {
    lang: 'en',
    subject: `${subject}: ${relay}`,
    body: `The relay ${relay} ${body}`,
    action: 'Open the licences',
    ways: [{ href: operator }],
    closing: why ? [`Hetzner said: ${why}`] : [],
  };
}
