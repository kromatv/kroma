import { ownerClaims, resetKeyCache, SETTINGS, team } from '@kromatv/relay-grant/testing';
import { vi } from 'vitest';
import worker from '../index';
import { DAY, NOW, party, type Service, service } from '../test-support';

export const ORIGIN = 'https://plus.kroma.tv';

/** The text of an answer on one line. */
export const textOf = async (response: Response) => (await response.text()).replaceAll(/\s+/g, ' ');

/** A licence with a day left, and the server that holds it. */
async function licensed(plus: Service) {
  const server = await party();
  const { key, id } = await plus.grant('plus-10', NOW + DAY);
  await plus.ask(server, { act: 'activate', key, accounts: 3 });
  return { id, server };
}

/** The service as its operator meets it, signed in through a stand-in for Cloudflare Access. */
export async function operated() {
  resetKeyCache();
  const plus = await service();
  const access = await team();
  vi.stubGlobal('fetch', access.certs);
  const signedIn = { 'cf-access-jwt-assertion': await access.sign(ownerClaims(NOW * 1000)) };
  Object.assign(plus.env, SETTINGS);
  return {
    plus,
    certs: access.certs,
    read: (headers: Record<string, string> = signedIn) =>
      worker.fetch(new Request(`${ORIGIN}/operator`, { headers }), plus.env),
    submit(path: string, fields: Record<string, string>, origin = ORIGIN) {
      const body = new URLSearchParams(fields).toString();
      const headers = {
        ...signedIn,
        'content-type': 'application/x-www-form-urlencoded',
        'content-length': String(body.length),
        origin,
      };
      const asked = new Request(`${ORIGIN}${path}`, { method: 'POST', headers, body });
      return worker.fetch(asked, plus.env);
    },
    licensed: () => licensed(plus),
  };
}

export type Operated = Awaited<ReturnType<typeof operated>>;
