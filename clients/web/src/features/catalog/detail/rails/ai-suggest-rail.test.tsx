// @vitest-environment jsdom

import { ItemId } from '@kromatv/client/media';
import { cleanup, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { showOnTitlePage, titleServer } from '#web/features/catalog/detail/title-stage.fixture';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { AiSuggestRail } from './ai-suggest-rail.component';

const ASK = 'GET /items/it1/ai-suggest';

const suggestions = (over: object = {}) => ({
  id: 'ai',
  title: 'More sand',
  layout: 'rail',
  items: [{ type: 'movie', item: mediaItem({ id: 'it2', title: 'Lawrence of Arabia' }) }],
  ...over,
});

const show = (auth?: Parameters<typeof showOnTitlePage>[1]) =>
  showOnTitlePage(<AiSuggestRail id={ItemId.parse('it1')} />, auth);

afterEach(cleanup);

describe('what the server suggests after a title', () => {
  it('leads to each suggestion, under what they have in common', async () => {
    titleServer({ [ASK]: suggestions({ reason: 'Because you liked Dune' }) });

    await show();

    expect(await screen.findByRole('heading', { name: 'More sand' })).toBeTruthy();
    expect(screen.getByText('Because you liked Dune')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Lawrence of Arabia' }).getAttribute('href')).toBe(
      '/movies/it2',
    );
  });

  it('needs no reason', async () => {
    titleServer({ [ASK]: suggestions() });

    await show();

    expect(await screen.findByRole('link', { name: 'Lawrence of Arabia' })).toBeTruthy();
  });

  it('says it is on its way while the server is still choosing', async () => {
    titleServer({ [ASK]: null });

    await show();

    expect(await screen.findByRole('heading', { name: 'AI suggestions' })).toBeTruthy();
    expect(screen.getByRole('progressbar')).toBeTruthy();
  });

  it('is not there when the server found nothing', async () => {
    titleServer({ [ASK]: suggestions({ items: [] }) });

    await show();

    expect(screen.queryByRole('heading')).toBeNull();
  });

  it.each([
    ['nobody is signed in', { user: null }],
    ['the session is still loading', { ready: false }],
  ])('is not asked for while %s', async (_, auth) => {
    const asked = titleServer({ [ASK]: suggestions() });

    await show(auth);

    expect(asked.map((one) => one.call)).not.toContain(ASK);
  });
});
