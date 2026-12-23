import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { askName, type Cloudflare, cloudflare, dns, ZONE } from '../names/test-support';
import { NOW, type Party } from '../test-support';
import { type Operated, operated, textOf } from './test-support';

const HOST = `max.${ZONE}`;
const DOMAIN = 'films.example.ch';

let desk: Operated;
let zone: Cloudflare;

beforeEach(async () => {
  desk = await operated();
  zone = cloudflare(desk.plus);
});

afterEach(() => vi.useRealTimers());

async function choose(server: Party, name: string) {
  const response = await desk.plus.ask(server, { act: 'name', name });
  return (await response.json()).error ?? response.status;
}

async function attached(server: Party) {
  dns({ [DOMAIN]: HOST });
  return desk.plus.ask(server, { act: 'domain', domain: DOMAIN });
}

async function named() {
  const held = await desk.licensed();
  await choose(held.server, 'max');
  await askName(desk.plus, held.server, { host: HOST });
  return held;
}

const looked = (id: string, strange: number) =>
  desk.plus.db
    .prepare('UPDATE licences SET strange = ?2, looked_at = ?3 WHERE id = ?1')
    .bind(id, strange, NOW)
    .run();

const takeBack = (id: string, name = 'max') =>
  desk.submit(`/operator/licences/${id}/name`, { name });

describe('the address of a server on the operator page', () => {
  it('opens the server, and says what the last look from outside found', async () => {
    const { id } = await named();
    const link = `<a href="https://${HOST}" rel="noreferrer">${HOST}</a>`;

    const before = await textOf(await desk.read());
    await looked(id, 0);
    const kroma = await textOf(await desk.read());
    await looked(id, 1);
    const strange = await textOf(await desk.read());

    expect(before).toContain(`${link}, not looked at yet`);
    expect(kroma).toContain(`${link}, last look 15 Jan 2027`);
    expect(strange).toContain(
      `${link}, something other than KROMA answered, last look 15 Jan 2027`,
    );
  });

  it('has the domain its owner attached beside it', async () => {
    const { server } = await named();
    await attached(server);

    const page = await textOf(await desk.read());

    expect(page).toContain(
      `${HOST}</a>, <a href="https://${DOMAIN}" rel="noreferrer">${DOMAIN}</a>,`,
    );
  });

  it('is the one its server asked for last', async () => {
    const { server } = await named();
    vi.setSystemTime((NOW + 1) * 1000);
    await choose(server, 'maxime');
    await askName(desk.plus, server, { host: `maxime.${ZONE}` });

    const page = await textOf(await desk.read());

    expect(page).toContain(`https://maxime.${ZONE}`);
    expect(page).not.toContain(`https://${HOST}`);
  });

  it('is on the licence of that server alone, once the zone shows it', async () => {
    const { server } = await desk.licensed();
    await choose(server, 'max');
    const before = await textOf(await desk.read());
    await askName(desk.plus, server, { host: HOST });
    await desk.licensed();

    const page = await textOf(await desk.read());

    expect(before).not.toContain('https://max.');
    expect(page.split(`href="https://${HOST}"`)).toHaveLength(2);
  });
});

describe('a name the operator takes back', () => {
  it('stops answering at once, and its server goes by its own again', async () => {
    const { id, server } = await named();
    const before = zone.of(HOST);

    const response = await takeBack(id);
    const { relay, licence } = await (await desk.plus.ask(server, { act: 'pass' })).json();

    expect(before).not.toEqual([]);
    expect(response.status).toBe(303);
    expect(response.headers.get('location')).toBe('/operator');
    expect(zone.of(HOST)).toEqual([]);
    expect(licence.name).toBeNull();
    expect(relay).not.toHaveProperty('host');
  });

  it('goes with the domain that leads to it', async () => {
    const { id, server } = await named();
    await attached(server);
    const before = await textOf(await desk.read());

    await takeBack(id);
    const { licence } = await (await desk.plus.ask(server, { act: 'pass' })).json();

    expect(before).toContain(DOMAIN);
    expect(licence.domain).toBeNull();
  });

  it('is closed to the one who had it, and to everybody else', async () => {
    const { id, server } = await named();
    const other = await desk.licensed();

    await takeBack(id);

    expect(await choose(server, 'max')).toBe('name-taken');
    expect(await choose(other.server, 'max')).toBe('name-taken');
    expect(await choose(server, 'maxime')).toBe(200);
  });

  it('is closed even when its licence had given it up once before', async () => {
    const { id, server } = await named();
    await choose(server, 'maxime');
    await choose(server, 'max');

    await takeBack(id);

    expect(await choose(server, 'max')).toBe('name-taken');
  });

  it('stays with a licence that goes by another one since', async () => {
    const { id, server } = await named();
    await choose(server, 'maxime');

    const response = await takeBack(id);
    const page = await textOf(await desk.read());

    expect(response.status).toBe(409);
    expect(await textOf(response)).toContain('The licence no longer has this name.');
    expect(page).toContain('Take maxime back');
  });

  it('is offered for a licence that chose one, and for no other', async () => {
    await desk.licensed();
    const without = await textOf(await desk.read());
    await named();

    const page = await textOf(await desk.read());

    expect(without).not.toContain('Take the name back');
    expect(page.split('Take the name back')).toHaveLength(2);
    expect(page).toContain('<button class="bad" name="name" value="max">Take max back</button>');
  });

  it('is not taken by a form without a name', async () => {
    const { id } = await named();

    const response = await desk.submit(`/operator/licences/${id}/name`, {});

    expect(response.status).toBe(400);
    expect(zone.of(HOST)).not.toEqual([]);
  });
});
