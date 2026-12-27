// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { useSharePage } from './share-page.hook';

const phone = vi.hoisted((): { session: object; share: ReturnType<typeof vi.fn> } => ({
  session: {},
  share: vi.fn(),
}));

vi.mock('@kromatv/app', () => ({
  shareableLink: async (_: unknown, { origin, path }: { origin: string; path: string }) =>
    `link to ${path} on ${origin}`,
}));
vi.mock('react-native', () => ({ Share: { share: phone.share } }));
vi.mock('#mobile/lib/session', () => ({ useSession: () => phone.session }));

beforeEach(() => {
  phone.session = { client: {}, serverUrl: 'https://home.test' };
  phone.share.mockReset().mockResolvedValue({ action: 'sharedAction' });
});

const press = () => renderHook(useSharePage).result.current('/movies/m1');

it("opens the share sheet on the link to the server's page", async () => {
  press();

  await vi.waitFor(() =>
    expect(phone.share).toHaveBeenCalledExactlyOnceWith({
      message: 'link to /movies/m1 on https://home.test',
    }),
  );
});

it('shares nothing before a sign-in', async () => {
  phone.session = { client: null, serverUrl: null };

  press();
  await Promise.resolve();

  expect(phone.share).not.toHaveBeenCalled();
});
