import * as z from 'zod/mini';
import type { SealKey } from './envelope';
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
  /** 32 bytes from the platform's secure random source. */
  seed(): Uint8Array | Promise<Uint8Array>;
  read(): Promise<string | null>;
  write(text: string): Promise<void>;
}

const KeptKey = z.object({
  id: z.string(),
  key: z.string(),
  server: z.string(),
  endpoint: z.string(),
});
const KeptKeys = z.catch(z.array(KeptKey), []);

// A push sealed with the key before this one may still be on its way, and a
// phone can be registered on several servers.
const KEPT = 8;

function keptKeys(text: string | null): z.infer<typeof KeptKeys> {
  if (text === null) {
    return [];
  }
  try {
    return KeptKeys.parse(JSON.parse(text));
  } catch {
    return [];
  }
}

/** The key called `id` in what a {@link SealVault} holds. */
export function keptKey(text: string | null, id: string): SealKey | undefined {
  return keptKeys(text).find((key) => key.id === id);
}

/** A client's side of sealing: making offers, and keeping the keys they lead
 * to in `vault`. */
export function createSealing(vault: SealVault) {
  return {
    async offer() {
      const { offerSeal } = await import('./offer');
      const half = offerSeal(await vault.seed(), vault.channel);
      return {
        sealOffer: half.publicKey,
        async accept(sealAnswer: string, { server, endpoint }: SealedRegistration) {
          const key = { ...half.accept(sealAnswer), server, endpoint };
          const kept = [key, ...keptKeys(await vault.read())].slice(0, KEPT);
          await vault.write(JSON.stringify(kept));
        },
      };
    },

    async covers({ server, endpoint }: SealedRegistration) {
      const kept = keptKeys(await vault.read());
      return kept.some((key) => key.server === server && key.endpoint === endpoint);
    },
  };
}
