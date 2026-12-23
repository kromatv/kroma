import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { readConfig, writeConfig } from '../config';
import type { Io } from './io';

const USERNAME = 'dev';
const EMAIL = 'dev@localhost';

const Registered = z.object({ token: z.string().nonempty() });

export interface Owner {
  username: string;
  password: string;
  token: string;
}

/** The password of every throwaway server's owner on this computer, made once
 *  and kept beside the logins, so that a browser that saved it stays right. */
function devPassword(): string {
  const config = readConfig();
  if (config.devPassword) {
    return config.devPassword;
  }
  const made = randomBytes(12).toString('base64url');
  writeConfig({ ...config, devPassword: made });
  return made;
}

/** Registers the first account of a fresh server, which makes it the owner,
 *  and ends the owner's setup so the web client opens on the home page. */
export async function createOwner(url: string, io: Pick<Io, 'fetch'>): Promise<Owner> {
  const password = devPassword();
  const res = await io.fetch(`${url}/api/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: EMAIL, username: USERNAME, password }),
  });
  if (!res.ok) {
    throw new Error(`creating the owner failed (${res.status}): ${(await res.text()).trim()}`);
  }
  const { token } = Registered.parse(await res.json());
  await endSetup(url, token, io);
  return { username: USERNAME, password, token };
}

async function endSetup(url: string, token: string, io: Pick<Io, 'fetch'>): Promise<void> {
  const res = await io.fetch(`${url}/api/admin/setup/end`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}` },
  });
  const older = res.status === 404 || res.status === 405;
  if (!res.ok && !older) {
    throw new Error(`ending the setup failed (${res.status}): ${(await res.text()).trim()}`);
  }
}
