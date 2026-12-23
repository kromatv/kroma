import type { Answers } from './plan';
import type { Versions } from './versions';

export function answers(over: Partial<Answers> = {}): Answers {
  return {
    id: 'tv.acme.notes',
    name: 'Notes',
    description: 'Jot things down',
    kind: 'full',
    storage: false,
    inRepo: false,
    ...over,
  };
}

export const V: Versions = {
  sdk: '1.2.3',
  server: '1.2.3',
  rustChannel: '1.99.0',
};
