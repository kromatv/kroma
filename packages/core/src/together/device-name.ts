import { PeerId } from '@kromatv/client/together';

const BYTES = 8;

const timedName = () =>
  [Date.now(), Math.round(performance.now() * 1000)].map((n) => n.toString(36)).join('-');

/** What a device calls itself in one room, a name and never a secret: 16 random
 * hex digits, or the moment it was asked on a device without `crypto`, as
 * React Native is. */
export function newName(): string {
  const bytes = globalThis.crypto?.getRandomValues?.(new Uint8Array(BYTES));
  return bytes
    ? Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
    : timedName();
}

/** `name` as the name of a device in a room, for the part `kind` it has there. */
export const deviceNamed = (kind: 's' | 't' | 'l', name: string): PeerId =>
  PeerId.parse(`${kind}${name}`);
