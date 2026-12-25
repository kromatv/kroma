import { type KeptKey, keptKeys } from './kept-keys';
import type { SealChannel } from './offer';

/** What a key was agreed for: one registration on one server. */
export interface SealedRegistration {
  server: string;
  endpoint: string;
}

/** Where a client keeps its keys: one text that the code opening a push, which
 * runs while the app is closed, reads as well. */
export interface SealVault {
  channel: SealChannel;
  read(): Promise<string | null>;
  write(text: string): Promise<void>;
}

const SEED_BYTES = 32;

// A push sealed with the key before this one may still be on its way, and a
// phone can be registered on several servers.
const KEPT = 8;

/** A client's side of sealing: making offers, and keeping the keys they lead
 * to in `vault`. It draws on `crypto.getRandomValues`, which React Native has to
 * be given. */
export function createSealing(vault: SealVault) {
  let lastWrite = Promise.resolve();
  const keep = async (key: KeptKey) => {
    const kept = [key, ...keptKeys(await vault.read())].slice(0, KEPT);
    await vault.write(JSON.stringify(kept));
  };
  return {
    async offer() {
      const seed = crypto.getRandomValues(new Uint8Array(SEED_BYTES));
      const { offerSeal } = await import('./offer');
      const half = offerSeal(seed, vault.channel);
      return {
        sealOffer: half.publicKey,
        async accept(sealAnswer: string, { server, endpoint }: SealedRegistration) {
          const key = { ...half.accept(sealAnswer), server, endpoint };
          const written = lastWrite.then(() => keep(key));
          lastWrite = written.catch(() => undefined);
          await written;
        },
      };
    },

    async covers({ server, endpoint }: SealedRegistration) {
      const kept = keptKeys(await vault.read());
      return kept.some((key) => key.server === server && key.endpoint === endpoint);
    },
  };
}
