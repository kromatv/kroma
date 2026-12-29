import { KromaApiError, KromaSchemaError } from '@kromatv/client';
import { I18nProvider } from '@kromatv/ui';
import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RouteError } from '#web/features/errors/error-page.component';
import { startAgain } from '#web/shared/lib/device/start-again';
import { NOWHERE, showPages } from '#web/shared/lib/navigation/memory-router.fixture';

const PART = new TypeError('Failed to fetch dynamically imported module: /assets/films.js');
const TITLE = 'No server answered at this address';

const assign = vi.fn();
const reload = vi.fn();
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

const away = async () => Promise.reject(new TypeError('Failed to fetch'));
const back = async () => new Response('newest');

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

const UNREADABLE = new KromaSchemaError('/home', []);

beforeEach(() => {
  vi.stubGlobal('location', { href: 'https://kroma.test/movies?genre=Drama', assign, reload });
  vi.stubGlobal('fetch', back);
});

describe('RouteError', () => {
  it('has the browser ask by itself on "Try again" when no server answered', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal('fetch', away);
    await fail(new TypeError('Load failed'));
    await pass(4000);

    tryAgain();

    expect(assign).toHaveBeenCalledExactlyOnceWith(
      'https://kroma.test/movies?genre=Drama&direct=1',
    );
  });

  it('draws the page again after an error of the server', async () => {
    await fail(new KromaApiError(500, 'GET /home failed (500)'));

    tryAgain();

    expect(screen.getByText('500')).toBeTruthy();
    expect(reset).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();
  });

  it('shows what KROMA says of a service that did not answer it', async () => {
    await fail(new KromaApiError(502, 'GET /discover failed (502)', { error: 'TMDB is away' }));

    expect(screen.getByText('TMDB is away')).toBeTruthy();
  });

  it('takes a fault of the app for one', async () => {
    await fail(new TypeError('x is not a function'));

    expect(screen.getByText('Something went wrong')).toBeTruthy();
  });

  it('hands over the technical details of a fault, to send with a report', async () => {
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const fault = new TypeError('x is not a function');
    await fail(fault);

    fireEvent.click(screen.getByText('Technical details'));
    fireEvent.click(await screen.findByRole('button', { name: 'Copy' }));

    expect(await screen.findByRole('button', { name: 'Copied' })).toBeTruthy();
    expect(writeText).toHaveBeenCalledExactlyOnceWith(fault.stack);
  });

  it('stays as it is when the browser refuses the clipboard', async () => {
    vi.stubGlobal('navigator', {});
    await fail(new TypeError('x is not a function'));

    fireEvent.click(screen.getByText('Technical details'));
    fireEvent.click(await screen.findByRole('button', { name: 'Copy' }));
    await act(async () => {});

    expect(screen.getByRole('button', { name: 'Copy' })).toBeTruthy();
  });

  it.each([
    [404, 'Page not found'],
    [401, 'Sign-in required'],
    [403, 'No access'],
  ])('names a %i and offers no second try', async (status, title) => {
    await fail(new KromaApiError(status, 'refused'));

    expect(screen.getByRole('heading', { level: 1, name: title })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});

describe('RouteError after an update', () => {
  it.each([
    ['a part of the app that is gone', PART],
    ['an answer this build cannot read', UNREADABLE],
  ])('starts the app again, with no error shown, for %s', async (_, error) => {
    await fail(error);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));

    expect(screen.queryByRole('heading')).toBeNull();
  });

  it.each([
    ['No server answered at this address', PART],
    ['Something went wrong', UNREADABLE],
  ])('says "%s" when that did not help', async (title, error) => {
    await startAgain();

    await fail(error);

    expect(await screen.findByText(title)).toBeTruthy();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('RouteError while the server restarts', () => {
  it.each(['Failed to fetch', 'NetworkError when attempting to fetch resource.', 'Load failed'])(
    'draws the page again by itself after "%s"',
    async (message) => {
      await fail(new TypeError(message));

      await vi.waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
      expect(screen.queryByText(TITLE)).toBeNull();
      expect(reload).not.toHaveBeenCalled();
    },
  );

  it('does so for the answer of what stands before the server', async () => {
    await fail(new KromaApiError(502, 'GET /home failed (502)'));

    await vi.waitFor(() => expect(reset).toHaveBeenCalledTimes(1));
  });

  it('says why nothing comes when that takes long, and still goes on once it is back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal('fetch', away);

    await fail(PART);
    await pass(3000);
    const early = screen.queryByText(TITLE);
    await pass(1500);

    expect(early).toBeNull();
    expect(screen.getByText(TITLE)).toBeTruthy();
    expect(reload).not.toHaveBeenCalled();

    vi.stubGlobal('fetch', back);
    await pass(1500);

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('leaves the page alone once the person went elsewhere', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.stubGlobal('fetch', away);
    await fail(PART);

    cleanup();
    vi.stubGlobal('fetch', back);
    await pass(5000);

    expect(reload).not.toHaveBeenCalled();
  });
});
