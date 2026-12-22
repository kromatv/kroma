import type { PushSealing } from '@kromatv/client/notifications';
import { createSealing } from '@kromatv/seal';
import { type NativeModule, requireOptionalNativeModule } from 'expo';

declare class PushSealNativeModule extends NativeModule {
  fillRandom(bytes: Uint8Array): void;
  read(): Promise<string | null>;
  write(text: string): Promise<void>;
}

const native = requireOptionalNativeModule<PushSealNativeModule>('PushSeal');

function sealingOver(half: PushSealNativeModule): PushSealing {
  const kept = createSealing({
    channel: 'push',
    read: () => half.read(),
    write: (text) => half.write(text),
  });
  return {
    ...kept,
    offer() {
      provideRandomValues(half);
      return kept.offer();
    },
  };
}

// Hermes has no `crypto`, and both ends of the agreement draw on it.
function provideRandomValues(half: PushSealNativeModule): void {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    return;
  }
  const getRandomValues = (bytes: Uint8Array) => {
    half.fillRandom(bytes);
    return bytes;
  };
  Object.assign(globalThis, { crypto: { getRandomValues } });
}

/** How this phone seals its pushes. The keys go where the code iOS and Android
 * run for a push finds them, app closed or not. Absent on a build without the
 * native half. */
export const pushSealing: PushSealing | undefined = native ? sealingOver(native) : undefined;
