import { StoreModule } from '@kromatv/client/modules';
import { declared } from '@kromatv/ui/testing';
import { screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import type { Offer, OfferState } from '../module-offers';
import { showStep } from '../setup-screen.fixture';
import { storeRow } from '../store-row.fixture';
import { OfferRow } from './offer-row.component';

const OFFER: Offer = {
  module: StoreModule.parse(storeRow('tv.test.remote')),
  needs: [],
  installed: false,
};

const PLAIN = 'var(--kroma-border)';
const ACCENT = 'var(--kroma-accent)';

const STATES: OfferState[] = ['open', 'picked', 'installed'];

it('edges the module picked apart from one that is open or already there', async () => {
  await showStep(
    STATES.map((state) => (
      <OfferRow key={state} offer={OFFER} state={state} onToggle={() => undefined} />
    )),
  );

  const edges = screen.getAllByRole('checkbox').map((row) => declared(row, 'borderTopColor'));

  expect(edges).toEqual([PLAIN, ACCENT, PLAIN]);
});
