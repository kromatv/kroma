import type { ActivateResult } from '@kromatv/ui';
import { useT } from '@kromatv/ui';
import { useState } from 'react';
import { useCooldown } from '#web/features/accounts/use-cooldown.hook';

export interface PinCheck {
  check: (pin: string) => Promise<ActivateResult>;
  /** The access itself is gone, which no PIN can fix. */
  onExpired: () => void;
}

interface Refusal {
  error?: string;
  retryAfter?: number;
  unreachable?: boolean;
}

function useRefusals() {
  const t = useT();
  const [error, setError] = useState<string | null>(null);
  const [refusals, setRefusals] = useState(0);
  const [cooldown, wait] = useCooldown();

  const refuse = ({ error: why, retryAfter = 0, unreachable }: Refusal) => {
    if (unreachable) {
      setError(t('error.serverBody'));
      return;
    }
    wait(retryAfter);
    setError(why || t('auth.pinIncorrect'));
    setRefusals((count) => count + 1);
  };

  return { error, refusals, cooldown, refuse, forget: () => setError(null) };
}

/** The PIN being typed and what came of the last one. `locked` takes no other
 *  while one is checked or a wait for too many tries runs, and `refusals`
 *  counts the wrong ones. */
export function usePinCheck({ check, onExpired }: PinCheck) {
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const { error, refusals, cooldown, refuse, forget } = useRefusals();
  const locked = busy || cooldown > 0;

  const submit = async (value: string) => {
    if (locked) {
      return;
    }
    setBusy(true);
    forget();
    const result = await check(value);
    setBusy(false);
    if (result.ok) {
      return;
    }
    if (result.needsPin || result.unreachable) {
      setPin('');
      refuse(result);
    } else {
      onExpired();
    }
  };

  const type = (value: string) => {
    forget();
    setPin(value);
  };

  return { pin, type, submit, busy, error, cooldown, locked, refusals };
}
