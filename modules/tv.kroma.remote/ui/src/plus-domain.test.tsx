// @vitest-environment jsdom
import type { RelayRoute } from '@kromatv/client/network';
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { PlusOutcome } from './api.gen';
import { click, mount, outcome, press } from './plus.fixture';
import { PlusAddress } from './plus-address.component';

const ADDRESS = 'https://max.example.org';
const DOMAIN = { address: 'https://films.example.com', signed: true, why: null };
const WAITING = { ...DOMAIN, signed: false };

afterEach(cleanup);

async function show(route: Partial<RelayRoute>, answer: PlusOutcome | Error = outcome()) {
  const { requests } = await mount(<PlusAddress name="max" />, {
    'GET /admin/network/relay': {
      state: 'connected',
      address: ADDRESS,
      takesNames: true,
      ...route,
    },
    'PUT /plus/domain': answer,
  });
  await screen.findByText(ADDRESS);
  return () => requests.filter(({ route: asked }) => asked === 'PUT /plus/domain');
}

async function open(answer?: PlusOutcome | Error) {
  const sent = await show({ domain: null }, answer);
  press('admin.plusDomainAttach');
  await screen.findByRole('dialog');
  return sent;
}

const entry = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'admin.plusDomainName' });
const type = (value: string) => fireEvent.change(entry(), { target: { value } });
const isClosed = () => expect(screen.queryByRole('dialog')).toBeNull();
const canSave = () =>
  screen.getByRole('button', { name: 'common.save' }).getAttribute('aria-disabled') !== 'true';

describe('PlusAttach', () => {
  it('attaches what was typed, and closes once the service took it', async () => {
    const sent = await open();
    const isEmptySaved = canSave();
    type(' Films.Example.com ');
    press('common.save');

    await waitFor(isClosed);
    expect(isEmptySaved).toBe(false);
    expect(sent()).toEqual([{ route: 'PUT /plus/domain', body: { domain: 'films.example.com' } }]);
  });

  it('is sent with the enter key once there is a domain to send', async () => {
    const sent = await open();
    fireEvent.keyDown(entry(), { key: 'Enter' });
    type('films.example.com');
    fireEvent.keyDown(entry(), { key: 'Enter' });

    await waitFor(isClosed);
    expect(sent()).toHaveLength(1);
  });

  it('gives the record to add, under the name that is typed', async () => {
    await open();
    const example = screen.getByText('films.example.com');
    type('cinema.example.net');

    expect(example.textContent).toBe('cinema.example.net');
    expect(screen.getByText('max.example.org')).toBeTruthy();
    expect(screen.getByText('admin.plusDomainRecord')).toBeTruthy();
    expect(screen.getByText('admin.plusDomainProxy')).toBeTruthy();
  });

  it.each<[string, PlusOutcome | Error, string]>([
    ['is none', outcome({ problem: 'domainInvalid' }), 'admin.plusDomainInvalid'],
    ['leads elsewhere', outcome({ problem: 'domainElsewhere' }), 'admin.plusDomainElsewhere'],
    ['could not be looked up', outcome({ problem: 'unreachable' }), 'admin.plusUnreachable'],
    ['got no answer', new Error('down'), 'admin.plusRefused'],
  ])('stays open and says why when the domain %s', async (_, answer, said) => {
    await open(answer);
    type('films.example.com');
    press('common.save');

    expect(await screen.findByText(said)).toBeTruthy();
    expect(screen.queryByText('admin.plusDomainRule')).toBeNull();
    expect(entry().value).toBe('films.example.com');
  });

  it('leaves everything as it is when it is closed', async () => {
    const sent = await open();
    type('films.example.com');
    press('common.cancel');

    isClosed();
    expect(sent()).toEqual([]);
  });

  it('is not offered by a server that answers at no other domain', async () => {
    await show({});

    expect(screen.queryByText('admin.plusDomainAttach')).toBeNull();
  });
});

const remove = async (confirmed: string) => {
  press('admin.plusDomainRemove');
  const asked = within(await screen.findByRole('dialog'));
  asked.getByText('admin.plusDomainRemoveHint');
  click(asked.getByRole('button', { name: confirmed }));
};

describe('the domain of the owner', () => {
  it.each<[string, Partial<RelayRoute>, string[]]>([
    ['is open', { domain: DOMAIN }, ['admin.plusDomainHint']],
    [
      'waits for its certificate',
      { domain: WAITING },
      ['admin.remoteDirectAsking', 'admin.plusAddressSecuring'],
    ],
    [
      'got no certificate',
      { domain: { ...WAITING, why: 'CAA forbids it' } },
      ['admin.remoteDirectNoCertificate', 'CAA forbids it'],
    ],
    [
      'waits for the relay',
      { state: 'unreachable', why: 'connection refused', domain: DOMAIN },
      ['admin.plusAddressUnreachable', 'admin.plusAddressConnecting'],
    ],
    [
      'has its certificate before the address does',
      { state: 'unsigned', why: null, domain: DOMAIN },
      ['admin.remoteDirectAsking', 'admin.plusAddressOpen', 'admin.plusDomainHint'],
    ],
  ])('stands under the address when it %s', async (_, route, said) => {
    await show(route);

    expect(screen.getByText('https://films.example.com')).toBeTruthy();
    expect(said.filter((words) => !screen.queryByText(words))).toEqual([]);
    expect(screen.queryByText('admin.plusDomainAttach')).toBeNull();
  });

  it('is taken away once that is confirmed', async () => {
    const sent = await show({ domain: DOMAIN });
    await remove('common.cancel');
    await waitFor(isClosed);
    const beforeTheYes = [...sent()];
    await remove('admin.plusDomainRemove');

    await waitFor(() => expect(sent()).toHaveLength(1));
    expect(beforeTheYes).toEqual([]);
    expect(sent()).toEqual([{ route: 'PUT /plus/domain', body: { domain: null } }]);
  });

  it('stays, with the reason, when it could not be taken away', async () => {
    await show({ domain: DOMAIN }, outcome({ problem: 'unreachable' }));
    await remove('admin.plusDomainRemove');

    expect(await screen.findByText('admin.plusUnreachable')).toBeTruthy();
  });

  it('is said to stop working when the name changes', async () => {
    await show({ domain: DOMAIN });
    press('admin.plusNameChange');
    await screen.findByRole('dialog');

    expect(screen.getByText('admin.plusNameDomain')).toBeTruthy();
  });

  it('is not spoken of when the name changes and there is none', async () => {
    await show({ domain: null });
    press('admin.plusNameChange');
    await screen.findByRole('dialog');

    expect(screen.queryByText('admin.plusNameDomain')).toBeNull();
  });
});
