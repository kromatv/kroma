import { dropKidsProfileAsk } from '@kromatv/core';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import type { Phase } from './sign-in-flow';

/** What the sign-in screen holds: the step it is on, what was typed, what is
 *  on its way and what went wrong. */
export interface SignInForm {
  phase: Phase;
  identifier: string;
  password: string;
  pin: string;
  busy: string | null;
  error: string | null;
  setPhase: (phase: Phase) => void;
  setIdentifier: (identifier: string) => void;
  setPassword: (password: string) => void;
  setPin: (pin: string) => void;
  setBusy: (busy: string | null) => void;
  setError: (error: string | null) => void;
  /** Leaves the step for the one before it; undefined on the first. */
  back: (() => void) | undefined;
}

function useRoutedPhase() {
  const { phase: asked } = useLocalSearchParams<{ phase?: string }>();
  const [phase, setPhase] = useState<Phase>({ kind: 'gate' });
  const [seen, setSeen] = useState<string>();
  if (seen !== asked) {
    setSeen(asked);
    if (asked === 'form') {
      setPhase({ kind: 'form' });
    }
  }
  return { phase, setPhase };
}

export function useSignInForm(): SignInForm {
  const { phase, setPhase } = useRoutedPhase();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const leaveFor = (kind: 'gate' | 'server') => () => {
    setPhase({ kind });
    setPassword('');
    setError(null);
  };
  const toServers = leaveFor('server');
  const toGate = () => {
    dropKidsProfileAsk();
    setPin('');
    leaveFor('gate')();
  };
  const back = { gate: undefined, form: toServers, server: toGate, pin: toGate, password: toGate };

  const held = { phase, identifier, password, pin, busy, error, back: back[phase.kind] };
  return { ...held, setPhase, setIdentifier, setPassword, setPin, setBusy, setError };
}
