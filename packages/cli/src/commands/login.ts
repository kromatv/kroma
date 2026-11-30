import { setTimeout as sleep } from 'node:timers/promises';
import * as p from '@clack/prompts';
import { normalizeServer } from '../config';
import { openBrowser } from '../open-browser';
import { DEFAULT_SERVER } from '../server';
import { keepSession, type Session } from './login-session';
import { type CodeLoginDeps, loginWithCode } from './login-with-code';
import { type Credentials, loginWithPassword } from './login-with-password';

export interface LoginOptions extends Credentials {
  server?: string | undefined;
  browser?: boolean | undefined;
}

function givenCredentials(options: LoginOptions): Credentials | undefined {
  const email = options.email || process.env.KROMA_EMAIL;
  const password = options.password || process.env.KROMA_PASSWORD;
  return email || password ? { email, password } : undefined;
}

function codeLoginDeps(options: LoginOptions): CodeLoginDeps {
  const opensBrowser = options.browser !== false && process.stdout.isTTY;
  return {
    fetch: (url, init) => fetch(url, init),
    sleep: (ms) => sleep(ms),
    openBrowser: opensBrowser ? openBrowser : () => undefined,
    print: (line) => p.log.message(line),
  };
}

/** `kroma login [server]`: sign in once, keep the session token for `dev` and
 *  `install`. With no email or password given, a signed-in account approves a
 *  Quick Connect code in a browser. `deps` replaces the code sign-in's network,
 *  clock and browser. */
export async function loginCommand(
  options: LoginOptions,
  deps: Partial<CodeLoginDeps> = {},
): Promise<number> {
  const url = normalizeServer(options.server || process.env.KROMA_SERVER || DEFAULT_SERVER);
  p.intro(`sign in to ${url}`);
  const given = givenCredentials(options);
  const session: Session = given
    ? await loginWithPassword(url, given)
    : await loginWithCode(url, { ...codeLoginDeps(options), ...deps });
  const kept = keepSession(url, session);
  p.outro(`signed in as ${session.user ?? 'an unnamed account'}; token kept in ${kept}`);
  return 0;
}
