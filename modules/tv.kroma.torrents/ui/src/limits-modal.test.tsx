// @vitest-environment jsdom

import type { Answers } from '@kromatv/module-sdk/testing';
import { act, cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LimitsModal } from './limits-modal.component';
import { back, fill, open, press, pressOn, settle } from './module-stage.fixture';

const READ = 'GET /downloads/limits';
const SAVE = 'PUT /downloads/limits';

const DOWN = 'downloads.limitDown';
const UP = 'downloads.limitUp';
const PARALLEL = 'downloads.limitParallel';

const LIMITS = { downKbps: 800, upKbps: 0, maxActive: 2 };
const NO_LIMIT = { downKbps: 0, upKbps: 0, maxActive: 0 };

async function modal(answers: Answers = {}) {
  const ended: boolean[] = [];
  const host = await open(<LimitsModal />, {
    answers: { [READ]: LIMITS, [SAVE]: NO_LIMIT, ...answers },
  });
  act(() => {
    void LimitsModal.call().then((saved) => ended.push(saved));
  });
  return { ended, host };
}

const field = (name: string) =>
  screen.getByLabelText<HTMLInputElement>(name, { selector: 'input' });

const NAMES = [DOWN, UP, PARALLEL];

const toggle = (name: string) => {
  const control = screen.getAllByLabelText('downloads.unlimited')[NAMES.indexOf(name)];
  return control ? pressOn(control) : Promise.reject(new Error(`no toggle for ${name}`));
};

afterEach(cleanup);

describe('the limits of the engine', () => {
  it('offers nothing to change until they are read', async () => {
    await modal();

    expect(screen.queryByLabelText('common.save')).toBeNull();
  });

  it('opens on what the engine is held to, an open one empty and not to be typed in', async () => {
    await modal();
    await settle();

    expect(NAMES.map((name) => field(name).value)).toEqual(['800', '', '2']);
    expect(NAMES.map((name) => field(name).readOnly)).toEqual([false, true, false]);
    expect(screen.getAllByText('downloads.unitKbps')).toHaveLength(1);
    expect(screen.getAllByText('downloads.unitAtOnce')).toHaveLength(1);
    expect(
      screen
        .getAllByLabelText('downloads.unlimited')
        .map((control) => control.getAttribute('aria-pressed')),
    ).toEqual(['false', 'true', 'false']);
  });

  it('reads as no limit at all when the engine does not answer', async () => {
    await modal({ [READ]: new Error('engine down') });
    await settle();

    expect(NAMES.map((name) => field(name).value)).toEqual(['', '', '']);
  });

  it('saves the numbers typed, whatever else was typed with them', async () => {
    const { ended, host } = await modal();
    await settle();

    fill(DOWN, '1 200 kb');
    fill(PARALLEL, '');
    await press('common.save');

    expect(host.requests.at(-1)).toEqual({
      route: SAVE,
      body: { downKbps: 1200, upKbps: 0, maxActive: 0 },
    });
    expect(ended).toEqual([true]);
  });

  it('starts an open limit from a sensible number', async () => {
    const { host } = await modal({ [READ]: NO_LIMIT });
    await settle();

    await toggle(DOWN);
    await toggle(UP);
    await toggle(PARALLEL);
    await press('common.save');

    expect(host.requests.at(-1)?.body).toEqual({ downKbps: 5120, upKbps: 5120, maxActive: 3 });
  });

  it('brings back the number it had when a limit is lifted and set again', async () => {
    await modal();
    await settle();

    await toggle(DOWN);
    const lifted = field(DOWN).value;
    await toggle(DOWN);

    expect(lifted).toBe('');
    expect(field(DOWN).value).toBe('800');
  });

  it('brings back the number typed last, not the one it opened on', async () => {
    await modal();
    await settle();

    fill(DOWN, '900');
    await toggle(DOWN);
    await toggle(DOWN);

    expect(field(DOWN).value).toBe('900');
  });

  it('stays open and says so when they were not saved', async () => {
    const { ended } = await modal({ [SAVE]: new Error('read only') });
    await settle();

    await press('common.save');

    expect(screen.getByText('downloads.limitsFailed')).toBeTruthy();
    expect(ended).toEqual([]);
  });

  it.each(['cancel', 'back'])('saves nothing on %s', async (way) => {
    const { ended, host } = await modal();
    await settle();

    await (way === 'cancel' ? press('common.cancel') : back());

    expect(ended).toEqual([false]);
    expect(host.requests).toHaveLength(1);
  });
});
