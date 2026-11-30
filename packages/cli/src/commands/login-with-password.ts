import * as p from '@clack/prompts';
import { Session } from './login-session';

/** What the flags or the environment already gave; the rest is asked for. */
export interface Credentials {
  email?: string | undefined;
  password?: string | undefined;
}

function answered(answer: string | typeof p.CANCEL_SYMBOL): string {
  if (p.isCancel(answer)) {
    throw new Error('cancelled');
  }
  return answer;
}

const required = (v: string | undefined) => (v ? undefined : 'required');

async function askEmail(given: string | undefined): Promise<string> {
  return given || answered(await p.text({ message: 'email or username', validate: required }));
}

async function askPassword(given: string | undefined): Promise<string> {
  return given || answered(await p.password({ message: 'password' }));
}

/** Signs in with an email or username and a password, for scripts and CI. */
export async function loginWithPassword(server: string, given: Credentials): Promise<Session> {
  const email = await askEmail(given.email);
  const password = await askPassword(given.password);
  const res = await fetch(`${server}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) {
    throw new Error(`login failed (${res.status}): ${(await res.text()).trim()}`);
  }
  const session = Session.parse(await res.json());
  return { token: session.token, user: session.user ?? email };
}
