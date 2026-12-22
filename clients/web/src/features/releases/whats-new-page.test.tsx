// @vitest-environment jsdom

import type { ReleasesView } from '@kromatv/client/releases';
import { declared, windowWidth } from '@kromatv/ui/testing';
import { QueryClient } from '@tanstack/react-query';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { press, showOnStage } from '#web/shared/lib/providers/page-stage.fixture';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { release } from './release.fixture';
import { WhatsNewPage } from './whats-new-page.component';

const VIEW: ReleasesView = {
  current: '0.1.38',
  unseen: null,
  releases: [
    release({ version: '0.1.39', date: '2026-09-13', fixed: ['Subtitles stay in time'] }),
    release({ version: '0.1.38', fixed: ['Seeking is quicker'] }),
  ],
};

const never = () => new Promise<Response>(() => undefined);
const refused = () => Promise.resolve(new Response(null, { status: 500 }));

function show(answer: () => Promise<Response>) {
  vi.stubGlobal('fetch', answer);
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return showOnStage(<WhatsNewPage />, { runtime: createWebTestRuntime({}, () => cache) });
}

async function showNotes(view: ReleasesView = VIEW) {
  await show(() => Promise.resolve(Response.json(view)));
  await screen.findByText('Up to date');
}

const versions = () => screen.getAllByRole('tab').map((tab) => tab.textContent);

beforeEach(() => windowWidth(1440));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it('opens on the notes of the latest version', async () => {
  await showNotes();

  expect(screen.getByRole('heading', { name: 'KROMA 0.1.39' })).toBeTruthy();
  expect(screen.getByText('Subtitles stay in time')).toBeTruthy();
});

it('lists every version, with its day and the one that runs', async () => {
  await showNotes();

  expect(versions()).toEqual(['0.1.39Sep 13, 2026', '0.1.38Current']);
});

it('shows the notes of the version that is pressed', async () => {
  await showNotes();

  await press(/0.1.38/, 'tab');

  expect(screen.getByRole('tab', { selected: true }).textContent).toContain('0.1.38');
  expect(screen.getByText('Seeking is quicker')).toBeTruthy();
  expect(screen.queryByText('Subtitles stay in time')).toBeNull();
});

it('lays the versions out on one line on a phone', async () => {
  windowWidth(390);

  await showNotes();

  expect(versions()).toHaveLength(2);
  expect(declared(screen.getByRole('tablist'), 'flex-direction')).toBe('row');
});

it('says there are no notes yet when no version has any', async () => {
  await showNotes({ ...VIEW, releases: [] });

  expect(screen.getByText('No release notes yet.')).toBeTruthy();
});

it('does not claim there are no notes while they load', async () => {
  await show(never);

  expect(screen.getByRole('heading', { name: "What's new" })).toBeTruthy();
  expect(screen.queryByText('No release notes yet.')).toBeNull();
});

it('says there are none, and no version either, when they cannot be read', async () => {
  await show(refused);

  expect(await screen.findByText('No release notes yet.')).toBeTruthy();
  expect(screen.queryByText('Up to date')).toBeNull();
});
