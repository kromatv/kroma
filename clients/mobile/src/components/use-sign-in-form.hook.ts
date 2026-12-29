import type { User } from '@kromatv/client/accounts';
import { dropKidsProfileAsk } from '@kromatv/core';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useT } from '#mobile/lib/i18n';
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
  /** Leaves the step for the one before it; null on the first. */
  back: (() => void) | null;
}

interface FormStart {
  gated: boolean;
  expired: User | null;
}

function firstPhase(expired: User | null): Phase {
  if (!expired) {
    return { kind: 'gate' };
  }
  const { username, avatarUrl = null } = expired;
  return { kind: 'password', username, avatarUrl };
}

function useRoutedPhase(expired: User | null) {
  const { phase: asked } = useLocalSearchParams<{ phase?: string }>();
  const [phase, setPhase] = useState(() => firstPhase(expired));
  const [seen, setSeen] = useState<string>();
  if (seen !== asked) {
    setSeen(asked);
    if (asked === 'form' || asked === 'server') {
      setPhase({ kind: asked });
    }
  }
  return { phase, setPhase };
}

/** The form's own state. `gated` says whether the phone has profiles to go back
 *  to: a new one starts on its servers. It starts on the password of the profile
 *  whose session just `expired`. */
export function useSignInForm({ gated, expired }: FormStart): SignInForm {
  const t = useT();
  const { phase, setPhase } = useRoutedPhase(expired);
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState(() => (expired ? t('auth.sessionExpiredHint') : null));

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
  const back = {
    gate: null,
    form: toServers,
    server: gated ? toGate : null,
    pin: toGate,
    password: toGate,
  };

  const held = { phase, identifier, password, pin, busy, error, back: back[phase.kind] };
  return { ...held, setPhase, setIdentifier, setPassword, setPin, setBusy, setError };
}
