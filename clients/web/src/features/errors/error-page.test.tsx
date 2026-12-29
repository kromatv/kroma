import { KromaApiError } from '@kromatv/client';
import { I18nProvider } from '@kromatv/ui';
import { fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RouteError } from '#web/features/errors/error-page.component';
import { NOWHERE, showPages } from '#web/shared/lib/navigation/memory-router.fixture';

const assign = vi.fn();
const reset = vi.fn();

const fail = (error: Error) =>
  showPages({
    '/': () => (
      <I18nProvider locale="en">
        <RouteError error={error} reset={reset} />
      </I18nProvider>
    ),
    ...NOWHERE,
  });

const tryAgain = () => fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

beforeEach(() => {
  vi.stubGlobal('location', { href: 'https://kroma.test/movies?genre=Drama', assign });
});

describe('RouteError', () => {
  it.each(['Failed to fetch', 'NetworkError when attempting to fetch resource.', 'Load failed'])(
    'says that no server answered for "%s", and has the browser ask by itself',
    async (message) => {
      await fail(new TypeError(message));

      tryAgain();

      expect(screen.getByText('No server answered at this address')).toBeTruthy();
      expect(assign).toHaveBeenCalledExactlyOnceWith(
        'https://kroma.test/movies?genre=Drama&direct=1',
      );
    },
  );

  it('draws the page again after an error of the server', async () => {
    await fail(new KromaApiError(500, 'GET /home failed (500)'));

    tryAgain();

    expect(screen.getByText('500')).toBeTruthy();
    expect(reset).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();
  });

  it('takes a fault of the app for one', async () => {
    await fail(new TypeError('x is not a function'));

    expect(screen.getByText('Something went wrong')).toBeTruthy();
  });

  it.each([
    [404, 'Page not found'],
    [401, 'Sign-in required'],
    [403, 'No access'],
  ])('names a %i and offers no second try', async (status, title) => {
    await fail(new KromaApiError(status, 'refused'));

    expect(screen.getByText(title)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});
