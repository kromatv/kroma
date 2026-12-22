// @vitest-environment jsdom
import { StoreModule } from '@kromatv/client/modules';
import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { Offer } from '../module-offers';
import { pendingAnswer } from '#web/shared/lib/providers/page-stage.fixture';
import { showStep } from '../setup-screen.fixture';
import { useOfferNotes } from './use-offer-lines.hook';

const OFFER: Offer = {
  module: StoreModule.parse({
    id: 'tv.test.remote',
    name: 'Remote access',
    version: '1.0.0',
    description: 'Public HTTPS access',
    library: false,
    dependencies: {},
    optionalDependencies: {},
    contributes: [],
    consumes: [],
    updateAvailable: false,
    compatible: true,
    source: 'Official',
    ui: { 'tv.test.discovery/devices': [{ id: 'devices' }] },
  }),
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
