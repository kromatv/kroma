// @vitest-environment jsdom
import { Focusable } from '@kromatv/ui/kit';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { NOWHERE, showPages } from '#web/shared/lib/navigation/memory-router.fixture';
import { useBack } from '#web/shared/lib/navigation/use-back.hook';

afterEach(cleanup);

function Detail() {
  const back = useBack('/movies');
  return <Focusable label="Back" onPress={back} />;
}

const stage = (at: string) => showPages({ '/movies/$id': Detail, ...NOWHERE }, { at });

describe('the Back of a page', () => {
  it('returns to the page before, with what it held', async () => {
    const router = await stage('/genres?sort=year');
    await router.navigate({ to: '/movies/$id', params: { id: 'm1' } });

    fireEvent.click(await screen.findByLabelText('Back'));

    await waitFor(() => expect(router.state.location.href).toBe('/genres?sort=year'));
  });

  it('takes the place of a page opened directly with its fallback', async () => {
    const router = await stage('/movies/m1');

    fireEvent.click(await screen.findByLabelText('Back'));

    await waitFor(() => expect(router.state.location.pathname).toBe('/movies'));
    expect(router.history.canGoBack()).toBe(false);
  });
});
