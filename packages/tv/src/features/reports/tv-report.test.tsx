// @vitest-environment jsdom

import { fakeClient } from '@kromatv/client/test';
import { I18nProvider } from '@kromatv/ui';
import { createInputTestHost } from '@kromatv/ui/testing';

import { act, cleanup, fireEvent, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveRedirect } from '#tv/shared/navigation/guard';
import { GUARD } from '#tv/shared/navigation/nav-policy';
import { EnvProvider } from '#tv/shared/providers/env';
import {
  TvClientProvider,
  type TvNav,
  TvNavProvider,
  TvOutlet,
  type TvRoutes,
  useNav,
} from '#tv/shared/navigation/router';
import { inFront, stubScreens } from '#tv/shared/navigation/router.fixtures';
import { TvReport } from '#tv/features/reports/tv-report.component';

const inputHost = createInputTestHost();

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  inputHost.clearPressGuard();
  // The router mirrors its stack to sessionStorage under a dev build, which the
  // runner is; without this each mount resumes the previous test's stack.
  sessionStorage.clear();
});

// TvApp's guard, verbatim in shape: the redirect is applied from an effect
// after the screen has mounted, which is what made a missing allow-list
// entry look like a screen that closes itself.
function Guard({ signedIn }: Readonly<{ signedIn: boolean }>) {
  const nav = useNav();
  useEffect(() => {
    const target = resolveRedirect(GUARD, { signedIn, kids: false }, nav.route.name);
    if (target) {
      nav.replace(target);
    }
  }, [signedIn, nav]);
  return <TvOutlet />;
}

function NavHandle({ onReady }: Readonly<{ onReady: (nav: TvNav) => void }>) {
  const nav = useNav();
  onReady(nav);
  return null;
}

function mountApp(createReport = vi.fn().mockResolvedValue({})) {
  const fake = fakeClient({ reports: { create: createReport } });
  let nav!: TvNav;
  inputHost.render(
    <EnvProvider platform="TV">
      <I18nProvider locale="en">
        <TvClientProvider client={fake}>
          <TvNavProvider screens={stubScreens({ report: TvReport })}>
            <NavHandle
              onReady={(n) => {
                nav = n;
              }}
            />
            <Guard signedIn />
          </TvNavProvider>
        </TvClientProvider>
      </I18nProvider>
    </EnvProvider>,
  );
  // A signed-in session belongs in the app, not on the picker the router opens
  // on; let the guard's effect move it before the test drives anything.
  act(() => {});
  return { nav: () => nav, createReport };
}

type Subject = TvRoutes['report'];
const FILM: Subject = { kind: 'movie', id: 'm1', title: 'Blade Runner 2049' };

const openReport = (app: ReturnType<typeof mountApp>, subject = FILM) =>
  act(async () => app.nav().go('report', subject));

describe('TvReport in the app', () => {
  it('stays on screen once opened, instead of being bounced away by the guard', async () => {
    const app = mountApp();
    await openReport(app);

    expect(screen.getByText('Report a problem')).toBeTruthy();
    expect(screen.getByText('Blade Runner 2049')).toBeTruthy();
    // The bug this pins: the guard replaced the stack and the film's report
    // turned into the home page on the very next tick.
    expect(inFront('screen:home')).toBeNull();
    expect(app.nav().route.name).toBe('report');
  });

  it('sends the report for the title it was opened on', async () => {
    const app = mountApp();
    await openReport(app);

    inputHost.clearPressGuard();
    fireEvent.click(screen.getByText('Audio problem'));
    fireEvent.click(screen.getByText('Send report'));

    expect(app.createReport).toHaveBeenCalledWith({
      subjectKind: 'movie',
      subjectId: 'm1',
      category: 'audio',
      message: null,
    });
    expect(await screen.findByText('Thanks, your report has been sent.')).toBeTruthy();
  });

  it('will not send until a category has been picked', async () => {
    const app = mountApp();
    await openReport(app);

    inputHost.clearPressGuard();
    fireEvent.click(screen.getByText('Send report'));
    expect(app.createReport).not.toHaveBeenCalled();
  });

  it('says why a report the server refused did not go', async () => {
    const app = mountApp(vi.fn().mockRejectedValue(new Error('offline')));
    await openReport(app);

    inputHost.clearPressGuard();
    fireEvent.click(screen.getByText('Audio problem'));
    fireEvent.click(screen.getByText('Send report'));

    expect(await screen.findByText('Could not send the report.')).toBeTruthy();
    // Still the form, so the same press can be tried again.
    expect(screen.getByText('Send report')).toBeTruthy();
  });
});

const SILO = {
  kind: 'show' as const,
  id: 's1',
  title: 'Silo',
  episodes: [{ id: 'e1', label: 'S01E01' }],
};

const send = () => {
  inputHost.clearPressGuard();
  fireEvent.click(screen.getByText('Audio problem'));
  fireEvent.click(screen.getByText('Send report'));
};

describe('a report on a series', () => {
  it.each([
    ['one episode', 'S01E01', { subjectKind: 'episode', subjectId: 'e1' }],
    ['the whole series', 'The whole series', { subjectKind: 'show', subjectId: 's1' }],
  ])('goes to %s when that is picked', async (_, label, subject) => {
    const app = mountApp();
    await openReport(app, SILO);

    inputHost.clearPressGuard();
    fireEvent.click(screen.getByText(label));
    send();

    expect(app.createReport).toHaveBeenCalledWith(expect.objectContaining(subject));
    expect(await screen.findByText('Thanks, your report has been sent.')).toBeTruthy();
  });
});

describe('a report on its way', () => {
  it('is sent once, however often the button is pressed', async () => {
    const app = mountApp(vi.fn(() => new Promise(() => undefined)));
    await openReport(app);

    send();
    fireEvent.click(screen.getByText('Send report'));

    expect(app.createReport).toHaveBeenCalledOnce();
  });

  it('leaves the screen a moment after it is in', async () => {
    vi.useFakeTimers();
    const app = mountApp();
    await openReport(app);

    send();
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)));
    await act(async () => void (await vi.advanceTimersByTimeAsync(1799)));
    const reading = app.nav().route.name;
    await act(async () => void (await vi.advanceTimersByTimeAsync(1)));

    expect(reading).toBe('report');
    expect(app.nav().route.name).toBe('home');
  });

  it('leaves the next screen alone when Back is quicker', async () => {
    vi.useFakeTimers();
    const app = mountApp();
    await openReport(app);
    send();
    await act(async () => void (await vi.advanceTimersByTimeAsync(0)));

    fireEvent.keyDown(window, { key: 'Escape' });
    act(() => app.nav().go('search'));
    await act(async () => void (await vi.advanceTimersByTimeAsync(1800)));

    expect(app.nav().route.name).toBe('search');
  });

  it('leaves the next screen alone when Back is quicker than the server', async () => {
    vi.useFakeTimers();
    const filed: (() => void)[] = [];
    const app = mountApp(
      vi.fn(
        () =>
          new Promise<void>((resolve) => {
            filed.push(resolve);
          }),
      ),
    );
    await openReport(app);
    send();

    fireEvent.keyDown(window, { key: 'Escape' });
    act(() => app.nav().go('search'));
    filed[0]?.();
    await act(async () => void (await vi.advanceTimersByTimeAsync(1800)));

    expect(app.nav().route.name).toBe('search');
  });
});

async function openTyping(app: ReturnType<typeof mountApp>) {
  await openReport(app);
  inputHost.clearPressGuard();
  fireEvent.click(screen.getByText('Add details'));
  inputHost.clearPressGuard();
}

// The keyboard needs the whole screen, so the details are a step rather than a
// field on the form.
describe('the details step', () => {
  it('replaces the form rather than sharing the screen with it', async () => {
    const app = mountApp();
    await openTyping(app);

    expect(screen.queryByText('Send report')).toBeNull();
    expect(screen.getByLabelText('Done')).toBeTruthy();
  });

  it('comes back to the form on Back, and only then leaves the screen', async () => {
    const app = mountApp();
    await openTyping(app);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByText('Send report')).toBeTruthy();
    expect(app.nav().route.name).toBe('report');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(app.nav().route.name).not.toBe('report');
  });

  it('returns to the form when the field is submitted, carrying what was typed', async () => {
    const app = mountApp();
    await openTyping(app);

    const field = screen.getByLabelText('Details (optional)');
    fireEvent.change(field, { target: { value: 'no sound after ten minutes' } });
    fireEvent.keyDown(field, { key: 'Enter' });

    expect(screen.getByText('Send report')).toBeTruthy();
    expect(screen.getByText('no sound after ten minutes')).toBeTruthy();
  });

  it('returns to the form from the keyboard’s own Done', async () => {
    const app = mountApp();
    await openTyping(app);

    fireEvent.change(screen.getByLabelText('Details (optional)'), {
      target: { value: 'subtitles are late' },
    });
    fireEvent.click(screen.getByLabelText('Done'));

    expect(screen.getByText('Send report')).toBeTruthy();
    expect(screen.getByText('subtitles are late')).toBeTruthy();
  });

  it('sends the details along with the report', async () => {
    const app = mountApp();
    await openTyping(app);

    fireEvent.change(screen.getByLabelText('Details (optional)'), {
      target: { value: '  it stutters  ' },
    });
    fireEvent.click(screen.getByLabelText('Done'));

    inputHost.clearPressGuard();
    fireEvent.click(screen.getByText('Audio problem'));
    fireEvent.click(screen.getByText('Send report'));

    expect(app.createReport).toHaveBeenCalledWith({
      subjectKind: 'movie',
      subjectId: 'm1',
      category: 'audio',
      message: 'it stutters',
    });
    expect(await screen.findByText('Thanks, your report has been sent.')).toBeTruthy();
  });
});
