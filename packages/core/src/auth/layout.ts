import { type SignInButton, type SignInMethods, signInButtons } from '@kromatv/client/accounts';

/** A way in that takes one press: a provider's button, or the passkey prompt. */
export type SignInPress =
  | { kind: 'provider'; id: string; provider: SignInButton }
  | { kind: 'passkey'; id: string };

/** How a sign-in screen arranges what a server offers: the one-press ways in
 * as one group, the password form as another, and which of the two the server
 * placed first. The group that leads carries the screen's main action. */
export interface SignInLayout {
  presses: SignInPress[];
  password: boolean;
  lead: 'presses' | 'password';
}

interface PasswordForm {
  kind: 'password';
}

/** Arranges `methods` for a shell. One that cannot prompt for a passkey passes
 * `passkey: false`, and the method is left out. */
export function signInLayout(
  methods: SignInMethods,
  { passkey = true }: Readonly<{ passkey?: boolean }> = {},
): SignInLayout {
  const providers = new Map(signInButtons(methods).map((button) => [button.id as string, button]));
  const ways = methods.methods.flatMap(({ id, kind }): Array<SignInPress | PasswordForm> => {
    if (kind === 'password') {
      return [{ kind }];
    }
    if (kind === 'passkey') {
      return passkey ? [{ kind, id }] : [];
    }
    const provider = providers.get(id);
    return provider ? [{ kind: 'provider', id, provider }] : [];
  });
  const presses = ways.filter((way) => way.kind !== 'password');
  return {
    presses,
    password: presses.length < ways.length,
    lead: ways[0]?.kind === 'password' ? 'password' : 'presses',
  };
}
