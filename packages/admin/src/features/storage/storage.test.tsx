// @vitest-environment jsdom

import { User } from '@kromatv/client/accounts';
import { ConfirmHost, KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost, rowHolding, windowWidth } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  answeringClient,
  ConsoleStage,
  measureEveryBox,
} from '#admin/shared/platform/console.fixture';
import { StorageScreen } from '#admin/features/storage/storage.component';

beforeEach(() => windowWidth(1280));

afterEach(() => {
  cleanup();
  windowWidth(0);
});

const inputHost = createInputTestHost();

const OWNER = User.parse({
  id: 'u-0',
  email: 'owner@example.test',
  username: 'owner',
  permissions: ['settings.manage'],
  createdAt: '2026-01-01T00:00:00Z',
  hasPin: false,
});

const KEYBOARD = { entry: { physicalKeyboard: true } };
const GB = 1e9;

const MEDIA = {
  name: 'Media',
  mount: '/volume1',
  fs: 'btrfs',
  totalBytes: 1000 * GB,
  usedBytes: 900 * GB,
  availableBytes: 100 * GB,
};

const SYSTEM = {
  name: '',
  mount: '/',
  fs: 'ext4',
  totalBytes: 100 * GB,
  usedBytes: 25 * GB,
  availableBytes: 75 * GB,
};

const STORAGE = {
  totalBytes: 1100 * GB,
  usedBytes: 925 * GB,
  availableBytes: 175 * GB,
  mediaBytes: 800 * GB,
  volumes: [MEDIA, SYSTEM],
  cache: {
    dir: '/var/cache/kroma',
    bytes: 12 * GB,
    limit: '80 Go',
    transcodeBytes: 3 * GB,
    transcodeLimit: '20 Go',
    imagesBytes: 9 * GB,
    imagesCount: 4321,
    enrichedItems: 120,
    enrichedShows: 30,
    embeddings: 77,
  },
};

const MAINTENANCE = {
  'POST /admin/cache/clear': { freedBytes: 12 * GB },
  'POST /admin/cache/reset-metadata': { items: 120, shows: 30 },
  'PUT /admin/settings': { updated: ['cacheLimit'] },
};

function storage(info: unknown = STORAGE) {
  const heard: string[] = [];
  const client = answeringClient({ 'GET /admin/storage': info, ...MAINTENANCE }, heard);
  inputHost.render(
    <ConsoleStage client={client} user={OWNER}>
      <KitProvider config={KEYBOARD}>
        <ConfirmHost>
          <StorageScreen />
        </ConfirmHost>
      </KitProvider>
    </ConsoleStage>,
  );
  return heard;
}

function press(element: Element | undefined) {
  inputHost.clearPressGuard();
  if (element) {
    fireEvent.click(element);
  }
}

function lastButton(name: string) {
  return screen.getAllByRole('button', { name }).at(-1);
}

function asked(heard: readonly string[], request: string) {
  return heard.filter((said) => said === request).length;
}

describe('the storage page', () => {
  it('shows each disk with how full it is, and what the caches hold', async () => {
    storage();

    expect(await screen.findByText('Media')).toBeTruthy();
    measureEveryBox(document);
    expect(screen.getByText('90% used')).toBeTruthy();
    expect(screen.getByText('25% used')).toBeTruthy();
    expect(screen.getByText('/var/cache/kroma')).toBeTruthy();
    expect(screen.getByText('4,321')).toBeTruthy();
    expect(screen.getByText('120 movies · 30 shows')).toBeTruthy();
    expect(screen.getByText('84%')).toBeTruthy();
  });

  it('says so when the server sees no disk', async () => {
    storage({ ...STORAGE, volumes: [] });

    expect(await screen.findByText('No volume detected.')).toBeTruthy();
  });

  it('says the images are being measured rather than count none', async () => {
    const cache = { ...STORAGE.cache, imagesCount: 0, imagesBytes: 0, imagesMeasured: false };
    storage({ ...STORAGE, cache });

    expect(await screen.findByText('Media')).toBeTruthy();
    measureEveryBox(document);
    expect(screen.getByText('Loading…')).toBeTruthy();
    expect(screen.queryByText('0')).toBeNull();
    expect(screen.getByText('Frees … of transcodes and downloaded images')).toBeTruthy();
  });

  it('empties the cache, then reads the page again', async () => {
    const heard = storage();
    await screen.findByText('Media');

    press(screen.getByRole('button', { name: 'Clear now' }));

    await waitFor(() => expect(asked(heard, 'POST /admin/cache/clear')).toBe(1));
    await waitFor(() => expect(asked(heard, 'GET /admin/storage')).toBe(2));
  });

  it('resets the metadata only once the question is answered yes', async () => {
    const heard = storage();
    await screen.findByText('Media');

    press(screen.getByRole('button', { name: 'Reset' }));
    press(await screen.findByRole('button', { name: 'Cancel' }));
    press(screen.getByRole('button', { name: 'Reset' }));
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Reset' })).toHaveLength(2));
    press(lastButton('Reset'));

    await waitFor(() => expect(asked(heard, 'POST /admin/cache/reset-metadata')).toBe(1));
  });

  it('saves a new limit for the image cache', async () => {
    const heard = storage();
    await screen.findByText('Media');

    press(screen.getByRole('combobox', { name: /^Image cache limit/ }));
    press(screen.getByRole('option', { name: /120/ }));

    await waitFor(() => expect(asked(heard, 'PUT /admin/settings')).toBe(1));
  });
});

describe('the storage page on a phone', () => {
  beforeEach(() => windowWidth(390));

  it('gives each figure and each disk a line, what goes with it below', async () => {
    storage();

    const media = rowHolding(await screen.findByText('Media'), '838 GB / 931 GB');
    const used = rowHolding(screen.getByText('Used'), '861 GB');

    expect(media).toBeTruthy();
    expect(used).toBeTruthy();
    expect(screen.getByText('/volume1 · btrfs')).toBeTruthy();
    expect(screen.getByText('84%')).toBeTruthy();
  });

  it('says so when the server sees no disk', async () => {
    storage({ ...STORAGE, volumes: [] });

    expect(await screen.findByText('No volume detected.')).toBeTruthy();
  });
});
