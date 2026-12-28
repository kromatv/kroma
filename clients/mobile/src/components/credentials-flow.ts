import { apiErrorText, KromaApiError } from '@kromatv/client';
import type { Translate } from '@kromatv/i18n';
import type { AuthSession } from '#mobile/lib/session';
import type { SignInForm } from './use-sign-in-form.hook';

/** What the way to the sign-in form, and out of it, needs from the screen. */
export interface CredentialsDeps {
  t: Translate;
  form: Pick<SignInForm, 'password' | 'setBusy' | 'setError' | 'setPhase'>;
  session: Pick<AuthSession, 'connect' | 'selectServer' | 'restoreProfiles'>;
  login: (who: string, password: string) => Promise<void>;
  enterApp: () => void;
}

/** Signs `who` in with the password typed, and enters the app. */
export async function signInWithPassword(deps: CredentialsDeps, who: string): Promise<void> {
  const { t, form } = deps;
  if (!who.trim() || !form.password) {
    return;
  }
  form.setBusy('login');
  form.setError(null);
  try {
    await deps.login(who.trim(), form.password);
    deps.enterApp();
  } catch (error) {
    const refused = error instanceof KromaApiError;
    form.setBusy(null);
    form.setError(
      refused ? apiErrorText(error, t('auth.invalidCredentials')) : t('auth.loginFailed'),
    );
  }
}

/** Opens the form of a server the phone already knows. */
export function openSavedServer({ form, session }: CredentialsDeps, url: string): void {
  session.selectServer(url);
  session.restoreProfiles(url);
  form.setError(null);
  form.setPhase({ kind: 'form' });
}

/** Connects to a server that may not answer, found on the network or known and
 *  out of reach, then opens its form. */
export async function openFoundServer(deps: CredentialsDeps, url: string): Promise<void> {
  const { t, form, session } = deps;
  form.setBusy(url);
  form.setError(null);
  try {
    await session.connect(url);
    form.setPhase({ kind: 'form' });
  } catch {
    form.setError(t('connect.serverNotFound'));
  } finally {
    form.setBusy(null);
  }
}
