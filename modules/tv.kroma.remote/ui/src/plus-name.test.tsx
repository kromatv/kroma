// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { PlusOutcome } from './api.gen';
import { FREE, LICENCE, LICENSED, mount, outcome, press } from './plus.fixture';
import { PlusName } from './plus-name.component';
import { PlusSection } from './plus-section.component';

const FIRST = 'https://nmdsavnjfdzmkqwya3bx.example.org';
const CHOSEN = 'https://max.example.org';

afterEach(cleanup);

async function open(name: string | null, answer: PlusOutcome | Error = outcome()) {
  const { requests } = await mount(<PlusName name={name} address={name ? CHOSEN : FIRST} />, {
    'PUT /plus/name': answer,
  });
  isClosed();
  press(name ? 'admin.plusNameChange' : 'admin.plusNameChoose');
  await screen.findByRole('dialog');
  return requests;
}

const entry = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'admin.plusName' });
const type = (value: string) => fireEvent.change(entry(), { target: { value } });
const isClosed = () => expect(screen.queryByRole('dialog')).toBeNull();
const canSave = () =>
  screen.getByRole('button', { name: 'common.save' }).getAttribute('aria-disabled') !== 'true';

describe('PlusName', () => {
  it('sends the name in small letters, and closes once the server goes by it', async () => {
    const requests = await open(null);
    type(' Max ');
    press('common.save');

    await waitFor(isClosed);
    expect(requests).toContainEqual({ route: 'PUT /plus/name', body: { name: 'max' } });
  });

  it('shows what follows the name, and says that the address of today stops working', async () => {
    await open(null);

    expect(screen.getByText('.example.org')).toBeTruthy();
    expect(screen.getByText('admin.plusNameRule')).toBeTruthy();
    expect(entry().getAttribute('aria-invalid')).not.toBe('true');
    expect(screen.getByText('admin.plusNameMoves')).toBeTruthy();
    expect(screen.getByText('admin.plusNameMovesHint')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'admin.plusNameReset' })).toBeNull();
  });

  it('has nothing to save before the name is another one', async () => {
    await open('max');
    const untouched = [entry().value, canSave()];
    type('  ');
    const isEmptySaved = canSave();
    type('MAX');
    const isSameSaved = canSave();
    type('maxime');

    expect(untouched).toEqual(['max', false]);
    expect([isEmptySaved, isSameSaved, canSave()]).toEqual([false, false, true]);
  });

  it('is sent with the enter key once there is a name to send', async () => {
    const requests = await open(null);
    fireEvent.keyDown(entry(), { key: 'Enter' });
    type('max');
    fireEvent.keyDown(entry(), { key: 'Enter' });

    await waitFor(isClosed);
    expect(requests).toEqual([{ route: 'PUT /plus/name', body: { name: 'max' } }]);
  });

  it('goes back to the name the server had first', async () => {
    const requests = await open('max');
    press('admin.plusNameReset');

    await waitFor(isClosed);
    expect(requests).toEqual([{ route: 'PUT /plus/name', body: { name: null } }]);
  });

  it.each<[string, PlusOutcome | Error, string]>([
    ['is taken', outcome({ problem: 'nameTaken' }), 'admin.plusNameTaken'],
    ['is kept back', outcome({ problem: 'nameRefused' }), 'admin.plusNameRefused'],
    ['is no name', outcome({ problem: 'nameInvalid' }), 'admin.plusNameInvalid'],
    ['changed too often', outcome({ problem: 'renamedTooOften' }), 'admin.plusRenamedTooOften'],
    ['got no answer', new Error('down'), 'admin.plusRefused'],
  ])('stays open and says why when the name %s', async (_, answer, said) => {
    await open(null, answer);
    type('max');
    press('common.save');

    expect(await screen.findByText(said)).toBeTruthy();
    expect(screen.queryByText('admin.plusNameRule')).toBeNull();
    expect(entry().getAttribute('aria-invalid')).toBe('true');
    expect(entry().value).toBe('max');
  });

  it('leaves everything as it is when it is closed', async () => {
    const requests = await open('max');
    type('maxime');
    press('common.cancel');

    isClosed();
    expect(requests).toEqual([]);
  });
});

const showPage = (name: string | null, standing: object = { takesNames: true }) =>
  mount(<PlusSection />, {
    'GET /plus': { ...LICENSED, licence: { ...LICENCE, name } },
    'GET /admin/network/relay': { state: 'connected', address: CHOSEN, ...standing },
  });

describe('the name on the KROMA+ page', () => {
  it('can be chosen, then changed', async () => {
    await showPage(null);
    await screen.findByText('admin.plusNameChoose');
    cleanup();
    await showPage('max');

    expect(await screen.findByText('admin.plusNameChange')).toBeTruthy();
  });

  it('is not offered by a server that does not go by a chosen name', async () => {
    await showPage(null, {});
    await screen.findByText(CHOSEN);

    expect(screen.queryByText('admin.plusNameChoose')).toBeNull();
  });

  it('is not offered without a licence', async () => {
    await mount(<PlusSection />, { 'GET /plus': FREE }, { openShop: () => undefined });

    expect(screen.queryByText('admin.plusNameChoose')).toBeNull();
  });
});
