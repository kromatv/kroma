// @vitest-environment jsdom
import { StoreModule } from '@kromatv/client/modules';
import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { Offer } from '../module-offers';
import { pendingAnswer } from '#web/shared/lib/providers/page-stage.fixture';
import { showStep } from '../setup-screen.fixture';
import { storeRow } from '../store-row.fixture';
import { useOfferNotes } from './use-offer-lines.hook';

const OFFER: Offer = {
  module: StoreModule.parse(
    storeRow('tv.test.remote', { ui: { 'tv.test.discovery/devices': [{ id: 'devices' }] } }),
  ),
  needs: [],
  installed: false,
};

function Notes() {
  return useOfferNotes(OFFER).map((note) => <p key={note}>{note}</p>);
}

it('names the page an offer fills by its module id while the catalog is being read', async () => {
  const fetchStoreCatalog = vi.fn(() => pendingAnswer().promise);

  await showStep(<Notes />, { modules: { fetchStoreCatalog } });

  expect(screen.getByText('Appears in: tv.test.discovery page')).toBeTruthy();
});
