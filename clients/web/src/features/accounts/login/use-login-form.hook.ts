import type { PublicUser, SignInButton, SignInMethods } from '@kromatv/client/accounts';
import { type SignInPress, signInLayout } from '@kromatv/core';
import { type SyntheticEvent, useState } from 'react';
import { passwordLeads } from '#web/features/accounts/login/password-leads';

export interface LoginFormOptions {
  profile: PublicUser | null;
  methods: SignInMethods;
  busy: boolean;
  canUsePasskey?: boolean;
  onSubmit: (identifier: string, password: string) => void;
  onPasskey: () => void;
  onProvider?: (provider: SignInButton) => void;
}

function usePasswordEntry({ profile, busy, onSubmit }: LoginFormOptions) {
  const [identifier, setIdentifier] = useState(profile?.username ?? '');
  const [password, setPassword] = useState('');
  const who = identifier.trim();
  const submit = () => {
    if (who && password && !busy) {
      onSubmit(who, password);
    }
  };
  return { identifier, setIdentifier, who, password, setPassword, submit };
}

/** What a person has typed into the sign-in form, and how the form is laid out
 * for what the server offers. `restricted` is a server with passwords off,
 * where `open` shows the fields an admin still has. */
export function useLoginForm(options: LoginFormOptions) {
  const { methods, canUsePasskey = false, onPasskey, onProvider } = options;
  const entry = usePasswordEntry(options);
  const [opened, setOpened] = useState(false);
  const layout = signInLayout(methods, { passkey: canUsePasskey });
  const leads = passwordLeads(layout);
  return {
    ...entry,
    layout,
    leads,
    typing: layout.password || opened,
    restricted: !layout.password,
    focused: leads || !layout.password,
    open: () => setOpened(true),
    send: (event: SyntheticEvent) => {
      event.preventDefault();
      entry.submit();
    },
    press: (pressed: SignInPress) => {
      if (pressed.kind === 'passkey') {
        onPasskey();
      } else {
        onProvider?.(pressed.provider);
      }
    },
  };
}
