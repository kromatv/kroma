// @vitest-environment jsdom
import { cleanup, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { PlusOutcome, Whereabouts } from './api.gen';
import { click, LICENCE, LICENSED, mount, outcome } from './plus.fixture';
import { PlusRelayPlace } from './plus-relay-place.component';
import { PlusSection } from './plus-section.component';

const GERMANY = { id: 'de', country: 'DE' };
const NEW_YORK = { id: 'us-east', country: 'US', city: 'New York' };
const NEAREST: Whereabouts = { at: 'de', open: [GERMANY, NEW_YORK] };

afterEach(cleanup);

const field = () => screen.queryByRole('combobox', { name: /^admin.plusPlace:/ });

async function choose(
  place: Whereabouts,
  option: string,
  answer: PlusOutcome | Error = outcome({ view: LICENSED }),
) {
  const { requests } = await mount(<PlusRelayPlace place={place} />, {
    'PUT /plus/place': answer,
  });
  click(screen.getByRole('combobox', { name: /^admin.plusPlace:/ }));
  click(await screen.findByRole('option', { name: option }));
  return requests;
}

describe('PlusRelayPlace', () => {
  it('is on the page of a licence, and says where the best relay is', async () => {
    await mount(<PlusSection />, {
      'GET /plus': { ...LICENSED, licence: { ...LICENCE, place: NEAREST } },
    });

    expect(field()?.getAttribute('aria-label')).toContain(
      'admin.plusPlaceBest {"place":"Germany"}',
    );
    expect(screen.getByText('admin.plusPlaceHint')).toBeTruthy();
  });

  it.each([
    ['one place alone', { at: 'de', open: [GERMANY] }],
    ['a service that says none', undefined],
  ])('is not there with %s', async (_, place) => {
    await mount(<PlusRelayPlace place={place} />, {});

    expect(field()).toBeNull();
  });

  it('sends the place that was chosen', async () => {
    const requests = await choose(NEAREST, 'United States, New York');

    await waitFor(() =>
      expect(requests).toContainEqual({ route: 'PUT /plus/place', body: { place: 'us-east' } }),
    );
  });

  it('leaves it to the service again', async () => {
    const chosen = { ...NEAREST, chosen: 'us-east', at: 'us-east' };

    const requests = await choose(chosen, 'admin.optionAuto');

    await waitFor(() =>
      expect(requests).toContainEqual({ route: 'PUT /plus/place', body: { place: null } }),
    );
  });

  it('says why nothing changed', async () => {
    await choose(NEAREST, 'United States, New York', outcome({ problem: 'unreachable' }));

    expect(await screen.findByText('admin.plusUnreachable')).toBeTruthy();
  });
});
