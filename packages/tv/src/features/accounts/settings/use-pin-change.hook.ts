import { type PinCall, type PinStep, sendPin, turnAfter } from '@kromatv/core';
import type { MessageKey } from '@kromatv/i18n';
import { useState } from 'react';
import { useAuth } from '#tv/shared/providers/auth';
import { useConnection } from '#tv/shared/providers/connection';
import { pinLockout } from '../pin-lockout';

type PinPane = { kind: 'menu'; done: boolean } | PinStep;

function startsOver(call: PinCall, error: unknown): boolean {
  return call.kind === 'save' && call.current !== undefined && pinLockout(error) === null;
}

/** The step the PIN pane is at, and what a PIN given to it does. A wrong
 * current PIN is only known once the new one is sent, and starts the change
 * over. */
export function usePinChange() {
  const { client } = useConnection();
  const { updateUser } = useAuth();
  const [step, setStep] = useState<PinPane>({ kind: 'menu', done: false });

  const submit = async (at: PinStep, pin: string): Promise<MessageKey | undefined> => {
    const turn = turnAfter(at, pin);
    if (turn.kind === 'ask') {
      setStep(turn.step);
      return turn.mismatch ? 'pin.mismatch' : undefined;
    }
    if (!client) {
      return undefined;
    }
    try {
      const { user } = await sendPin(client.accounts, turn);
      updateUser(user);
      setStep({ kind: 'menu', done: true });
      return undefined;
    } catch (error) {
      if (!startsOver(turn, error)) {
        throw error;
      }
      setStep({ kind: 'current', goal: 'change' });
      return 'auth.pinCurrentWrong';
    }
  };

  return { step, setStep, submit };
}
