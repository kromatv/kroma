import { type ResolvedOrigin, resolveServerOrigin } from '@kromatv/core';
import { type Dispatch, type SetStateAction, useEffect, useState } from 'react';

const TYPING_PAUSE_MS = 700;

/** What is known of the address being typed: whether it is being asked, and
 * the last answer with the address that gave it. */
export interface AddressReading {
  probing: boolean;
  answer: { address: string; origin: ResolvedOrigin | null } | null;
}

export interface AddressProbe {
  reading: AddressReading;
  resolve: () => Promise<ResolvedOrigin | null>;
}

const probing = (reading: AddressReading): AddressReading => ({ ...reading, probing: true });

function useProbeOnPause(value: string, onReading: Dispatch<SetStateAction<AddressReading>>) {
  useEffect(() => {
    const address = value.trim();
    if (!address) {
      return undefined;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      onReading(probing);
      void resolveServerOrigin(address).then((origin) => {
        if (!cancelled) {
          onReading({ probing: false, answer: { address, origin } });
        }
      });
    }, TYPING_PAUSE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value, onReading]);
}

/** Which server answers at the address being typed, and over which scheme, since
 * only one of the two is safe to put a password into. It asks once the typing
 * pauses; `resolve` does not wait for that, and asks at once when it has to. */
export function useAddressProbe(value: string): AddressProbe {
  const [reading, setReading] = useState<AddressReading>({ probing: false, answer: null });
  const [readValue, setReadValue] = useState(value);
  if (readValue !== value) {
    setReadValue(value);
    setReading({ probing: reading.probing && value.trim() !== '', answer: null });
  }
  useProbeOnPause(value, setReading);

  const resolve = async () => {
    const address = value.trim();
    if (reading.answer?.address === address) {
      return reading.answer.origin;
    }
    setReading(probing);
    const origin = await resolveServerOrigin(address);
    setReading({ probing: false, answer: { address, origin } });
    return origin;
  };

  return { reading, resolve };
}
