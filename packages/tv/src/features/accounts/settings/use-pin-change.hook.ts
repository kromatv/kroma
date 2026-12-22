import type { KromaClient } from '@kromatv/client';
import type { MessageKey } from '@kromatv/i18n';
import { useState } from 'react';
import { useAuth } from '#tv/shared/providers/auth';
import { useConnection } from '#tv/shared/providers/connection';
import { pinLockout } from '../pin-lockout';
import { type PinCall, pinMove, type PinPrompt, type PinStep } from './pin-steps';

function send(client: KromaClient, call: PinCall) {
  return call.kind === 'save'
    ? client.accounts.setPin(call.pin, call.current)
    : client.accounts.clearPin(call.current);
}

function startsOver(call: PinCall, cause: unknown): boolean {
  return call.kind === 'save' && call.current !== undefined && pinLockout(cause) === null;
}

/** The step the PIN pane is at, and what a PIN given to it does. A wrong
 * current PIN is only known once the new one is sent, and starts the change
 * over. */
export function usePinChange() {
  const { client } = useConnection();
  const { updateUser } = useAuth();
  const [step, setStep] = useState<PinStep>({ kind: 'menu', done: false });

  const submit = async (at: PinPrompt, pin: string): Promise<MessageKey | undefined> => {
    const move = pinMove(at, pin);
    if (move.kind === 'ask') {
      setStep(move.step);
      return move.refused;
    }
    if (!client) {
      return undefined;
    }
    try {
      const { user } = await send(client, move);
      updateUser(user);
      setStep({ kind: 'menu', done: true });
      return undefined;
    } catch (cause) {
      if (!startsOver(move, cause)) {
        throw cause;
      }
      setStep({ kind: 'current', next: 'change' });
      return 'auth.pinCurrentWrong';
    }
  };

  return { step, setStep, submit };
}
