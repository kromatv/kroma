import type { KromaClient } from '@kromatv/client';
import {
  type AuthResult,
  DEFAULT_SIGN_IN_METHODS,
  type InviteToken,
  type SignInMethods,
  type WebAuthnCredential,
  type WebAuthnOptions,
} from '@kromatv/client/accounts';
import type { FlowKeys, FlowReturn, FlowStarted, ProviderId } from '@kromatv/client/sso';
import { type FlowEnd, flowReturns, type FlowStore, type PendingFlow } from './provider-flow';

/** How a shell takes a person to a provider and back. */
export interface FlowBrowser {
  /** Sends the person to `url`. An app's browser resolves with the address it
   * came back on, or `null` when it closed with none. The flow is kept either
   * way: on some systems the return reaches the app as a link after the
   * browser has reported itself closed, and `resume` then collects it. A web
   * page resumes on return, and resolves `null` only if the person goes back. */
  open(url: string): Promise<string | null>;
  /** What to tell the server about coming back. A web page leaves it out. */
  from?: FlowReturn;
}

export interface AuthOptions {
  client: KromaClient;
  browser: FlowBrowser;
  store: FlowStore;
  /** Runs the platform's passkey prompt. Left out where there is none. */
  passkey?: (options: WebAuthnOptions) => Promise<WebAuthnCredential>;
}

export interface ProviderFlowOptions {
  /** Where in the client to come back to. Defaults to `/`. */
  returnTo?: string;
  /** The invitation the person arrived on, for a sign-in. */
  invite?: InviteToken;
}

interface Departure extends Pick<PendingFlow, 'purpose' | 'provider'> {
  started: Promise<FlowStarted>;
  returnTo?: string;
}

/** Every way to sign in to a server, behind one object. The shell supplies
 * how it opens a browser and where it keeps a pending flow, and everything
 * else is the same on the web, a phone and a television. */
export function createAuth({ client, browser, store, passkey }: AuthOptions) {
  const resume = flowReturns(client, store);
  const { from } = browser;

  async function through({ started, returnTo = '/', ...flow }: Departure): Promise<FlowEnd | null> {
    const { flowId, secret, authorizeUrl } = await started;
    store.save({ ...flow, flowId, secret, returnTo });
    const back = await browser.open(authorizeUrl);
    return back === null ? null : resume(back);
  }

  return {
    methods: async (): Promise<SignInMethods> =>
      (await client.accounts.config()).signIn ?? DEFAULT_SIGN_IN_METHODS,

    signIn: {
      password: (identifier: string, password: string): Promise<AuthResult> =>
        client.accounts.login(identifier, password),

      /** Rejects when the shell gave no passkey prompt. */
      passkey: () => signInWithPasskey(client, passkey),

      /** `null` when the browser closed with no return. Read `result.status`: only `signedIn`
       * carries a session. */
      with: (provider: ProviderId, { invite, returnTo }: ProviderFlowOptions = {}) =>
        through({
          purpose: 'signIn',
          provider,
          returnTo,
          started: client.sso.start(provider, { invite, from }),
        }),
    },

    link: (provider: ProviderId, { returnTo }: ProviderFlowOptions = {}) =>
      through({ purpose: 'link', provider, returnTo, started: client.sso.link(provider, from) }),

    test: (provider: ProviderId, { returnTo }: ProviderFlowOptions = {}) =>
      through({ purpose: 'test', provider, returnTo, started: client.sso.test(provider, from) }),

    resume,

    /** Links the identity a flow left waiting to the signed-in account. */
    claim: async (keys: FlowKeys): Promise<void> => {
      await client.sso.claim(keys);
      store.clear();
    },
  };
}

async function signInWithPasskey(
  { accounts: { passkeys } }: KromaClient,
  prompt: AuthOptions['passkey'],
): Promise<AuthResult> {
  if (!prompt) {
    throw new Error('this shell has no passkey prompt');
  }
  const { ceremonyId, options } = await passkeys.authStart();
  return passkeys.authFinish({ ceremonyId, credential: await prompt(options) });
}

export type Auth = ReturnType<typeof createAuth>;
