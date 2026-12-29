import type { SplashCover } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { useT } from '#mobile/lib/i18n';
import { useSession } from '#mobile/lib/session';
import type { MobileAccount } from '#mobile/lib/storage';
import { openFoundServer, openSavedServer, signInWithPassword } from './credentials-flow';
import { enterSavedAccount } from './sign-in-flow';
import { useClientCache, useSplashCovers } from './sign-in-hooks';
import { useProviderGate } from './sign-in-providers.hook';
import { type SignInForm, useSignInForm } from './use-sign-in-form.hook';
import { type SignInGate, useSignInGate } from './use-sign-in-gate.hook';
import { type SignInServers, useSignInServers } from './use-sign-in-servers.hook';

/** The sign-in screen's state and everything its steps can do. */
export interface SignIn {
  form: SignInForm;
  covers: SplashCover[];
  servers: SignInServers;
  gate: SignInGate;
  serverUrl: string | null;
  providers: Pick<ReturnType<typeof useProviderGate>, 'methods' | 'notice' | 'press'>;
  avatarOn: (serverUrl: string | null, avatarUrl: string | null | undefined) => string | null;
  enter: (account: MobileAccount, pin?: string) => void;
  submit: (who: string) => void;
  openSaved: (url: string) => void;
  openFound: (url: string) => void;
  forgetServer: (url: string) => void;
  addServer: () => void;
  join: () => void;
}

function doorsOf({ replace, push }: ReturnType<typeof useRouter>) {
  return {
    enterApp: () => replace('/(app)/(tabs)'),
    welcome: () => replace('/(app)/welcome'),
    addServer: () => push('/connect'),
    join: () => push('/join'),
  };
}

export function useSignIn(): SignIn {
  const t = useT();
  const router = useRouter();
  const session = useSession();
  const { serverUrl, accounts, expired } = session;
  const clientFor = useClientCache();
  const form = useSignInForm({ gated: accounts.length > 0 || serverUrl !== null, expired });
  const servers = useSignInServers(session, form.phase);
  const { enterApp, welcome, ...doors } = doorsOf(router);
  const way = { ...form, session, clientFor, t, enterApp, online: servers.online };
  const enter = (account: MobileAccount, pin?: string) => void enterSavedAccount(way, account, pin);
  const serverLabel = serverUrl ? servers.nameOf(serverUrl) : 'KROMA';
  const providers = useProviderGate({ ...way, welcome, serverName: serverLabel });
  const credentials = { t, form, session, enterApp, login: providers.loginAndClaim };
  return {
    form,
    servers,
    serverUrl,
    providers,
    covers: useSplashCovers(serverUrl, clientFor),
    gate: useSignInGate({ session, form, servers, clientFor, enter, enterApp }),
    avatarOn: (url, avatar) => (url ? clientFor(url).media.artwork.resolve(avatar) : null),
    enter,
    submit: (who) => void signInWithPassword(credentials, who),
    openSaved: (url) => openSavedServer(credentials, url),
    openFound: (url) => void openFoundServer(credentials, url),
    forgetServer: session.forgetServer,
    ...doors,
  };
}
