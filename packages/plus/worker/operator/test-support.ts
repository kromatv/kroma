import { device, enter, knows, ORIGIN, send, visit } from '../door/test-support';
import { DAY, NOW, party, type Service, service } from '../test-support';

/** The text of an answer on one line. */
export const textOf = async (response: Response) => (await response.text()).replaceAll(/\s+/g, ' ');

/** A licence with a day left, and the server that holds it. */
async function licensed(plus: Service) {
  const server = await party();
  const { key, id } = await plus.grant('plus-10', NOW + DAY);
  await plus.ask(server, { act: 'activate', key, accounts: 3 });
  return { id, server };
}

/** The service as its operator meets it, signed in with a passkey. */
export async function operated() {
  const plus = await service();
  const phone = await device();
  await knows(plus, phone);
  const signedIn = { cookie: await enter(plus, phone) };
  return {
    plus,
    read: (headers: Record<string, string> = signedIn) => visit(plus, '/operator', headers),
    submit: (path: string, fields: Record<string, string>, origin = ORIGIN) =>
      send(plus, { path, fields, headers: { ...signedIn, origin } }),
    licensed: () => licensed(plus),
  };
}

export type Operated = Awaited<ReturnType<typeof operated>>;
