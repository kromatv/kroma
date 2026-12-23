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
import { type FlowEnd, type FlowPurpose, flowReturns, type FlowStore } from './provider-flow';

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

/** Every way to sign in to a server, behind one object. The shell supplies
 * how it opens a browser and where it keeps a pending flow, and everything
 * else is the same on the web, a phone and a television. */
export function createAuth({ client, browser, store, passkey }: AuthOptions) {
  const resume = flowReturns(client, store);

  async function through(
    purpose: FlowPurpose,
    provider: ProviderId,
    begin: () => Promise<FlowStarted>,
    options: ProviderFlowOptions,
  ): Promise<FlowEnd | null> {
    const started = await begin();
    store.save({
      flowId: started.flowId,
      secret: started.secret,
      purpose,
      provider,
      returnTo: options.returnTo ?? '/',
    });
    const back = await browser.open(started.authorizeUrl);
    return back === null ? null : resume(back);
  }

  return {
    /** The ways in this server offers, in the order to draw them. */
    methods: async (): Promise<SignInMethods> =>
      (await client.accounts.config()).signIn ?? DEFAULT_SIGN_IN_METHODS,

    signIn: {
      password: (identifier: string, password: string): Promise<AuthResult> =>
        client.accounts.login(identifier, password),

      /** Rejects when the shell gave no passkey prompt. */
      passkey: async (): Promise<AuthResult> => {
        if (!passkey) {
          throw new Error('this shell has no passkey prompt');
        }
        const { ceremonyId, options } = await client.accounts.passkeys.authStart();
        const credential = await passkey(options);
        return client.accounts.passkeys.authFinish({ ceremonyId, credential });
      },

      /** Signs in through `provider`. `null` when the browser closed with no
       * return. Read `result.status`: only `signedIn` carries a session. */
      with: (provider: ProviderId, options: ProviderFlowOptions = {}) =>
        through(
          'signIn',
          provider,
          () => client.sso.start(provider, { invite: options.invite, from: browser.from }),
          options,
        ),
    },

    /** Adds `provider` to the signed-in account. */
    link: (provider: ProviderId, options: ProviderFlowOptions = {}) =>
      through('link', provider, () => client.sso.link(provider, browser.from), options),

    /** Runs an admin's test sign-in at a saved provider. */
    test: (provider: ProviderId, options: ProviderFlowOptions = {}) =>
      through('test', provider, () => client.sso.test(provider, browser.from), options),

    resume,

    /** Links the identity a flow left waiting to the signed-in account. */
    claim: async (keys: FlowKeys): Promise<void> => {
      await client.sso.claim(keys);
      store.clear();
    },
  };
}

export type Auth = ReturnType<typeof createAuth>;
