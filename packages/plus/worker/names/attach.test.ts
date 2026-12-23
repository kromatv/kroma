import { describe, expect, it } from 'vitest';
import { type Party, party, type Service } from '../test-support';
import { askName, dns, type Holder, holder, ZONE } from './test-support';

const DOMAIN = 'films.example.ch';

async function told(response: Promise<Response>) {
  const { status, ...rest } = await response.then(async (answer) => ({
    status: answer.status,
    ...(await answer.json()),
  }));
  return { status, ...rest };
}

const attach = (plus: Service, server: Party, domain: string | null) =>
  told(plus.ask(server, { act: 'domain', domain }));
const name = (plus: Service, server: Party, chosen: string | null) =>
  told(plus.ask(server, { act: 'name', name: chosen }));
const pass = (plus: Service, server: Party) => told(plus.ask(server, { act: 'pass' }));

const hostsOf = (relay: { pass: string }) =>
  JSON.parse(Buffer.from(relay.pass.split('.')[1] ?? '', 'base64url').toString()).hosts;

async function another({ plus }: Holder) {
  const server = await party();
  const { key } = await plus.grant('plus-home');
  await plus.ask(server, { act: 'activate', key });
  return server;
}

describe('a domain somebody attaches to their server', () => {
  it('is reached beside the host the server had', async () => {
    const { plus, server, host } = await holder();
    dns({ [DOMAIN]: host });

    const { relay, licence } = await attach(plus, server, `https://${DOMAIN}/`);

    expect(relay.domain).toBe(DOMAIN);
    expect(relay).not.toHaveProperty('host');
    expect(hostsOf(relay)).toEqual([DOMAIN]);
    expect(licence.domain).toBe(DOMAIN);
    expect((await pass(plus, server)).relay.domain).toBe(DOMAIN);
  });

  it('is reached beside the name its owner chose', async () => {
    const { plus, server } = await holder();
    dns({ [DOMAIN]: `max.${ZONE}` });
    await name(plus, server, 'max');

    const { relay } = await attach(plus, server, DOMAIN);

    expect(relay).toMatchObject({ host: `max.${ZONE}`, domain: DOMAIN });
    expect(hostsOf(relay)).toEqual([`max.${ZONE}`, DOMAIN]);
  });

  it('needs no record in the zone of the relays', async () => {
    const { plus, zone, server, host } = await holder();
    dns({ [DOMAIN]: host });
    await attach(plus, server, DOMAIN);

    const refused = await askName(plus, server, { host: DOMAIN });

    expect(refused.status).toBe(403);
    expect(zone.calls).toEqual([]);
  });

  it('is refused while it leads elsewhere, is none, or cannot be looked up', async () => {
    const { plus, server, host } = await holder();
    dns({ [DOMAIN]: `lea.${ZONE}`, 'failing.example.ch': 2, 'mine.example.ch': host });
    await attach(plus, server, 'mine.example.ch');

    const refused = [
      await attach(plus, server, DOMAIN),
      await attach(plus, server, 'example.ch'),
      await attach(plus, server, ''),
      await attach(plus, server, 'failing.example.ch'),
    ];

    expect(refused).toEqual([
      { status: 409, error: 'domain-elsewhere' },
      { status: 409, error: 'domain-invalid' },
      { status: 409, error: 'domain-invalid' },
      { status: 503, error: 'dns-silent' },
    ]);
    expect((await pass(plus, server)).licence.domain).toBe('mine.example.ch');
  });

  it('is taken away again', async () => {
    const { plus, server, host } = await holder();
    const { asked } = dns({ [DOMAIN]: host });
    await attach(plus, server, DOMAIN);

    const { relay, licence } = await attach(plus, server, null);

    expect(relay).not.toHaveProperty('domain');
    expect(hostsOf(relay)).toBeUndefined();
    expect(licence.domain).toBeNull();
    expect(asked).toHaveLength(1);
  });

  it('goes to the server it leads to now', async () => {
    const held = await holder();
    const { plus, server, host } = held;
    const other = await another(held);
    await name(plus, other, 'lea');
    dns({ [DOMAIN]: host });
    await attach(plus, server, DOMAIN);
    dns({ [DOMAIN]: `lea.${ZONE}` });

    const { relay } = await attach(plus, other, DOMAIN);

    expect(relay.domain).toBe(DOMAIN);
    expect((await pass(plus, server)).licence.domain).toBeNull();
  });

  it('is gone once the name it leads to is', async () => {
    const { plus, server } = await holder();
    dns({ [DOMAIN]: `max.${ZONE}` });
    await name(plus, server, 'max');
    await attach(plus, server, DOMAIN);

    const same = await name(plus, server, 'max');
    const renamed = await name(plus, server, 'lea');

    expect(same.licence.domain).toBe(DOMAIN);
    expect(renamed.licence.domain).toBeNull();
    expect(hostsOf(renamed.relay)).toEqual([`lea.${ZONE}`]);
  });

  it('follows a chosen name to another server, and no other host', async () => {
    const { plus, server, host, key } = await holder();
    const [second, third] = [await party(), await party()];
    dns({ [DOMAIN]: host, 'max.example.ch': `max.${ZONE}` });
    await attach(plus, server, DOMAIN);

    const unnamed = await told(plus.ask(second, { act: 'activate', key }));
    await name(plus, second, 'max');
    await attach(plus, second, 'max.example.ch');
    const named = await told(plus.ask(third, { act: 'activate', key }));

    expect(unnamed.licence.domain).toBeNull();
    expect(named.licence.domain).toBe('max.example.ch');
  });

  it('is not for a server without a licence', async () => {
    const { plus } = await holder();

    const answered = await attach(plus, await party(), DOMAIN);

    expect(answered).toEqual({ status: 200, relay: null, licence: null });
  });
});
