// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PlusView } from './api.gen';
import { click, FREE, LICENCE, LICENSED, mount, outcome, press, VIEW } from './plus.fixture';
import { PlusSection } from './plus-section.component';

const PAGE = 'https://checkout.example.org/c/1';
const KEY = 'KROMA-AAAAA-BBBBB-CCCCC-DDDDD-EEEEE';
const PLAN = {
  id: 'plus-home',
  monthlyBytes: 1024 ** 4,
  bps: 100_000_000,
  yearly: { amount: 2900, currencies: ['usd', 'eur'] },
  isAvailable: true,
};

async function confirmed(name: string) {
  press(name);
  const dialog = within(await screen.findByRole('dialog'));
  click(dialog.getByRole('button', { name }));
}

function enterKey() {
  fireEvent.change(screen.getByLabelText('admin.plusKey'), { target: { value: KEY } });
  press('admin.plusUseKey');
}

function onTheWeb(view: PlusView, answers: Record<string, unknown> = {}) {
  const openShop = vi.fn();
  const page = mount(<PlusSection />, { 'GET /plus': view, ...answers }, { openShop });
  return page.then((host) => ({ ...host, openShop }));
}

afterEach(() => {
  cleanup();
  history.replaceState(null, '', '/');
});

describe('PlusSection where a purchase can be opened', () => {
  it('offers a licence to a server that has none', async () => {
    await onTheWeb(FREE);

    expect(screen.getByText('admin.plusOffer')).toBeTruthy();
    expect(screen.queryByText('admin.plusTraffic')).toBeNull();
  });

  it('says nothing on a server too old to hold one', async () => {
    await onTheWeb({ ...FREE, isSupported: false });

    expect(screen.queryByText('KROMA+')).toBeNull();
  });

  it('reads the plans only when they are asked for, then opens the purchase', async () => {
    const { requests, openShop } = await onTheWeb(FREE, {
      'GET /plus/plans': { plans: [PLAN], soldIn: ['CH'] },
      'POST /plus/purchase': outcome({ url: PAGE }),
    });
    expect(requests.map(({ route }) => route)).not.toContain('GET /plus/plans');

    press('admin.plusSeePlans');
    await screen.findByText('admin.plusPlanSize {"size":"1 TB"}');
    press('admin.plusPlanPrice {"price":"$29"}');

    await waitFor(() => expect(openShop).toHaveBeenCalledWith(PAGE));
    expect(requests).toContainEqual({
      route: 'POST /plus/purchase',
      body: { plan: 'plus-home', every: 'year', direct: true },
    });
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('sells a plan by the month once that is chosen, and by the year where it has no other price', async () => {
    const monthly = { amount: 300, currencies: ['usd', 'eur'] };
    const family = { ...PLAN, id: 'plus-family', yearly: { ...PLAN.yearly, amount: 5900 } };
    const { requests } = await onTheWeb(FREE, {
      'GET /plus/plans': { plans: [{ ...PLAN, monthly }, family], soldIn: [] },
      'POST /plus/purchase': outcome({ url: PAGE }),
    });
    press('admin.plusSeePlans');
    await screen.findByRole('button', { name: 'admin.plusPlanPrice {"price":"$29"}' });

    click(screen.getByRole('radio', { name: 'admin.plusPayMonthly' }));
    press('admin.plusPlanPriceMonthly {"price":"$3"}');

    await waitFor(() =>
      expect(requests).toContainEqual({
        route: 'POST /plus/purchase',
        body: { plan: 'plus-home', every: 'month', direct: true },
      }),
    );
    expect(
      screen.getByRole('button', { name: 'admin.plusPlanPrice {"price":"$59"}' }),
    ).toBeTruthy();
  });

  it('shows a plan nobody can buy now, with nothing to press', async () => {
    await onTheWeb(FREE, {
      'GET /plus/plans': { plans: [{ ...PLAN, isAvailable: false }], soldIn: [] },
    });

    press('admin.plusSeePlans');

    const closed = await screen.findByRole('button', { name: 'admin.plusPlanClosed' });
    expect(closed.getAttribute('aria-disabled')).toBe('true');
  });

  it('says where a buyer may live before anyone pays', async () => {
    await onTheWeb(FREE, { 'GET /plus/plans': { plans: [PLAN], soldIn: ['CH', 'LI'] } });

    press('admin.plusSeePlans');

    expect(await screen.findByText('admin.plusSoldIn {"count":2}')).toBeTruthy();
  });

  it('says what a plan includes, and counts no country when it sells in all of them', async () => {
    await onTheWeb(FREE, { 'GET /plus/plans': { plans: [PLAN], soldIn: [] } });

    press('admin.plusSeePlans');

    await screen.findByText('admin.plusPlanSize {"size":"1 TB"}');
    expect(screen.getByText('admin.plusPlanSpeed {"speed":100}')).toBeTruthy();
    expect(screen.queryByText(/admin.plusSoldIn/)).toBeNull();
  });

  it('says that no plan is on sale', async () => {
    await onTheWeb(FREE, { 'GET /plus/plans': { plans: [], soldIn: ['CH'] } });

    press('admin.plusSeePlans');

    expect(await screen.findByText('admin.plusNoPlans')).toBeTruthy();
  });

  it('waits for the licence of a purchase that is under way', async () => {
    await onTheWeb({ ...FREE, isBuying: true });

    expect(screen.getByText('admin.plusBuying')).toBeTruthy();
  });

  it('uses the key that was typed', async () => {
    const { requests } = await onTheWeb(FREE, { 'PUT /plus/key': outcome() });

    enterKey();

    await waitFor(() =>
      expect(requests).toContainEqual({
        route: 'PUT /plus/key',
        body: { key: KEY, direct: true },
      }),
    );
  });

  it('leaves the direct connection alone for whoever says no to it', async () => {
    history.replaceState(null, '', `/admin/remote#plus=${KEY}`);
    const { requests } = await onTheWeb(FREE, { 'PUT /plus/key': outcome() });

    click(screen.getByRole('switch', { name: 'admin.plusDirect' }));
    press('admin.plusTurnOn');

    await waitFor(() =>
      expect(requests).toContainEqual({
        route: 'PUT /plus/key',
        body: { key: KEY, direct: false },
      }),
    );
  });

  it('asks nothing of the router for a key typed while a purchase is under way', async () => {
    const buying = { ...FREE, isBuying: true };
    const { requests } = await onTheWeb(buying, { 'PUT /plus/key': outcome() });

    enterKey();

    await waitFor(() =>
      expect(requests).toContainEqual({
        route: 'PUT /plus/key',
        body: { key: KEY, direct: false },
      }),
    );
  });

  it.each([
    ['is on already', FREE, { ...VIEW, direct: true }],
    ['was chosen with the purchase under way', { ...FREE, isBuying: true }, VIEW],
  ])('does not ask about a direct connection that %s', async (_, plus, remote) => {
    await onTheWeb(plus, { 'GET /remote': remote });

    expect(screen.getByText('admin.plusOffer')).toBeTruthy();
    expect(screen.queryByRole('switch')).toBeNull();
  });

  it('turns on a licence bought on the site with one press', async () => {
    history.replaceState(null, '', `/admin/remote?x=1#plus=${KEY}`);
    const answers = { 'GET /plus': FREE, 'PUT /plus/key': outcome({ view: LICENSED }) };
    const { requests } = await mount(<PlusSection />, answers, { openShop: vi.fn() });
    expect(screen.queryByText('admin.plusOffer')).toBeNull();
    answers['GET /plus'] = LICENSED;

    press('admin.plusTurnOn');

    await waitFor(() => expect(location.href).toMatch(/\/admin\/remote\?x=1$/));
    expect(requests).toContainEqual({
      route: 'PUT /plus/key',
      body: { key: KEY, direct: true },
    });
    expect(screen.queryByText('admin.plusAlreadyLicensed')).toBeNull();
  });

  it('keeps that licence at hand when it was not taken', async () => {
    history.replaceState(null, '', `/admin/remote#plus=${KEY}`);
    await onTheWeb(FREE, { 'PUT /plus/key': outcome({ problem: 'unreachable' }) });

    press('admin.plusTurnOn');

    expect(await screen.findByText('admin.plusUnreachable')).toBeTruthy();
    expect(location.hash).toBe(`#plus=${KEY}`);
  });

  it('leaves a running licence alone when another one is handed to it', async () => {
    history.replaceState(null, '', `/admin/remote#plus=${KEY}`);

    await onTheWeb(LICENSED);

    expect(screen.getByText('admin.plusAlreadyLicensed')).toBeTruthy();
    expect(screen.queryByText('admin.plusTurnOn')).toBeNull();
  });

  it.each(['plus=KROMA-1', `plus=${KEY}<b>`, 'other=1'])('is not led by "%s"', async (hash) => {
    history.replaceState(null, '', `/admin/remote#${hash}`);

    await onTheWeb(FREE);

    expect(screen.getByText('admin.plusOffer')).toBeTruthy();
  });

  it.each([
    ['unknownKey', 'admin.plusUnknownKey'],
    ['alreadyLicensed', 'admin.plusAlreadyLicensed'],
    ['movedTooOften', 'admin.plusMovedTooOften'],
    ['unreachable', 'admin.plusUnreachable'],
    ['tooManyRequests', 'admin.plusTooManyRequests'],
    ['noLicence', 'admin.plusRefused'],
  ] as const)('says why a key was not taken: %s', async (problem, said) => {
    await onTheWeb(FREE, { 'PUT /plus/key': outcome({ problem }) });

    enterKey();

    expect(await screen.findByText(said)).toBeTruthy();
  });

  it('says so when the server itself fails', async () => {
    await onTheWeb(FREE, { 'PUT /plus/key': new Error('down') });

    enterKey();

    expect(await screen.findByText('admin.plusRefused')).toBeTruthy();
  });

  it('offers nothing to buy while a licence runs', async () => {
    await onTheWeb(LICENSED);

    expect(screen.getByText('admin.plusActive')).toBeTruthy();
    expect(screen.queryByText('admin.plusOffer')).toBeNull();
  });

  it('offers a licence again once the last one has ended', async () => {
    await onTheWeb({ ...LICENSED, licence: { ...LICENCE, standing: { state: 'ended' } } });

    expect(screen.getByText('admin.plusEndedHint')).toBeTruthy();
    expect(screen.getByText('admin.plusOffer')).toBeTruthy();
  });

  it('opens the page where the subscription is managed', async () => {
    const { openShop } = await onTheWeb(LICENSED, {
      'POST /plus/management': outcome({ url: PAGE }),
    });

    press('admin.plusManage');

    await waitFor(() => expect(openShop).toHaveBeenCalledWith(PAGE));
  });

  it('has no subscription to manage for a licence that was given', async () => {
    await onTheWeb({ ...LICENSED, licence: { ...LICENCE, isManaged: false } });

    expect(screen.queryByText('admin.plusManage')).toBeNull();
  });

  it('shows a new key once it has been confirmed', async () => {
    await onTheWeb(LICENSED, { 'POST /plus/key': outcome({ key: KEY }) });

    await confirmed('admin.plusNewKey');

    expect(await screen.findByText(`admin.plusYourKey {"key":"${KEY}"}`)).toBeTruthy();
  });

  it('gives the licence up and shows the key to use it elsewhere', async () => {
    const { requests } = await onTheWeb(LICENSED, {
      'DELETE /plus/key': outcome({ key: KEY }),
    });

    await confirmed('admin.plusRelease');

    expect(await screen.findByText(`admin.plusYourKey {"key":"${KEY}"}`)).toBeTruthy();
    expect(requests.map(({ route }) => route)).toContain('DELETE /plus/key');
  });

  it.each(['admin.plusNewKey', 'admin.plusRelease'])('changes nothing on a no: %s', async (act) => {
    const { requests } = await onTheWeb(LICENSED);

    press(act);
    click(await screen.findByRole('button', { name: 'common.cancel' }));

    expect(requests.every(({ route }) => route.startsWith('GET '))).toBe(true);
  });
});

describe('PlusSection in an app whose store forbids it', () => {
  it('says nothing to a server that has no licence', async () => {
    await mount(<PlusSection />, { 'GET /plus': FREE });

    expect(screen.queryByText('KROMA+')).toBeNull();
  });

  it('shows the licence, with nothing to press', async () => {
    await mount(<PlusSection />, { 'GET /plus': LICENSED });

    expect(screen.getByText('admin.plusActive')).toBeTruthy();
    expect(screen.queryAllByRole('button')).toEqual([]);
  });

  it('offers nothing once the licence has ended', async () => {
    const ended = { ...LICENSED, licence: { ...LICENCE, standing: { state: 'ended' } } };

    await mount(<PlusSection />, { 'GET /plus': ended });

    expect(screen.getByText('admin.plusEnded')).toBeTruthy();
    expect(screen.queryByText('admin.plusOffer')).toBeNull();
    expect(screen.queryAllByRole('button')).toEqual([]);
  });
});
