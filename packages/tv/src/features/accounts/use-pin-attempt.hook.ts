import type { MessageKey } from '@kromatv/i18n';
import { useEffect, useState } from 'react';
import { pinLockout } from './pin-lockout';

export interface PinAttemptHost {
  onSubmit: (pin: string) => Promise<MessageKey | undefined>;
  wrongKey: MessageKey;
}

export interface PinAttempt {
  digits: string;
  busy: boolean;
  error: MessageKey | null;
  refusals: number;
  waitSeconds: number;
  submit: (pin: string) => Promise<void>;
  edit: (next: (typed: string) => string) => void;
}

function useRefusals(wrongKey: MessageKey) {
  const [error, setError] = useState<MessageKey | null>(null);
  const [refusals, setRefusals] = useState(0);
  const [waitSeconds, setWaitSeconds] = useState(0);

  useEffect(() => {
    if (waitSeconds <= 0) {
      return undefined;
    }
    const tick = setTimeout(() => setWaitSeconds(waitSeconds - 1), 1000);
    return () => clearTimeout(tick);
  }, [waitSeconds]);

  const refuse = (key: MessageKey) => {
    setError(key);
    setRefusals((count) => count + 1);
  };

  const fail = (thrown: unknown) => {
    const wait = pinLockout(thrown);
    setWaitSeconds(wait ?? 0);
    refuse(wait === null ? wrongKey : 'auth.pinLocked');
  };

  return { error, refusals, waitSeconds, refuse, fail, forgive: () => setError(null) };
}

/** The digits typed so far and what became of the last whole PIN. Nothing is
 * taken while one is being verified, nor while the server asks to wait.
 * `refusals` counts the PINs refused. */
export function usePinAttempt({ onSubmit, wrongKey }: PinAttemptHost): PinAttempt {
  const [digits, setDigits] = useState('');
  const [busy, setBusy] = useState(false);
  const { refuse, fail, forgive, ...refusal } = useRefusals(wrongKey);
  const blocked = busy || refusal.waitSeconds > 0;

  const submit = async (pin: string) => {
    if (blocked) {
      return;
    }
    forgive();
    setBusy(true);
    try {
      const refused = await onSubmit(pin);
      if (refused) {
        refuse(refused);
      }
    } catch (error) {
      fail(error);
    }
    setDigits('');
    setBusy(false);
  };

  const edit = (next: (typed: string) => string) => {
    if (!blocked) {
      forgive();
      setDigits(next);
    }
  };

  return { ...refusal, digits, busy, submit, edit };
}
