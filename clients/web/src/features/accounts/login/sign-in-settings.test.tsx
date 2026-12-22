// @vitest-environment jsdom
import type { Locale } from '@kromatv/i18n';
import { I18nProvider } from '@kromatv/ui';
import { cleanup, fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { press } from '#web/shared/lib/providers/page-stage.fixture';
import { showPage } from '../accounts-stage.fixture';
import { SignInSettings } from './sign-in-settings.component';

const INFO = {
  version: '0.1.40',
  build: 3500000,
  commit: 'abc1234',
  commitFull: 'abc1234def',
  branch: 'main',
  dirty: false,
  buildDate: '2026-11-25T10:00:00',
  repository: null,
};
const LOCAL = { ...INFO, build: null, dirty: true, buildDate: 'just now' };

const HEALTH = {
  status: 'ok',
  name: 'Den',
  version: '0.1.39',
  build: 3488516,
  commit: '74f8960',
  ffprobe: true,
  libraries: 1,
  items: 1200,
  shows: 80,
};

const health = vi.fn<() => Promise<Response>>();

function Speaking() {
  const [locale, setLocale] = useState<Locale>('en');
  return (
    <I18nProvider locale={locale} onLocaleChange={setLocale}>
      <SignInSettings info={INFO} />
    </I18nProvider>
  );
}

beforeEach(() => {
  health.mockImplementation(async () => Response.json(HEALTH));
  vi.stubGlobal('fetch', health);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the gate's settings", () => {
  it('stay behind their gear, and ask the server nothing before', async () => {
    await showPage(<SignInSettings info={INFO} />);

    expect(screen.queryByText('Interface language')).toBeNull();
    expect(health).not.toHaveBeenCalled();
  });

  it('name the build of this client', async () => {
    await showPage(<SignInSettings info={INFO} />);

    await press('Settings');

    expect(screen.getByText('v0.1.40 · build 3500000')).toBeTruthy();
    expect(screen.getByText('abc1234 · main')).toBeTruthy();
    expect(screen.getByText('Nov 25, 2026, 10:00 AM')).toBeTruthy();
  });

  it('say a local build has changes no commit holds', async () => {
    await showPage(<SignInSettings info={LOCAL} />);

    await press('Settings');

    expect(screen.getByText('v0.1.40 · dev abc1234')).toBeTruthy();
    expect(screen.getByText('abc1234-dirty · main')).toBeTruthy();
    expect(screen.getByText('just now')).toBeTruthy();
  });

  it('name the server and what it holds', async () => {
    await showPage(<SignInSettings info={INFO} />);

    await press('Settings');

    expect(await screen.findByText('Den')).toBeTruthy();
    expect(screen.getByText('v0.1.39 · build 3488516')).toBeTruthy();
    expect(screen.getByText('1 library · 1200 media items · 80 series')).toBeTruthy();
  });

  it('leave the server blank while it does not answer', async () => {
    health.mockReturnValue(new Promise(() => undefined));
    await showPage(<SignInSettings info={INFO} />);

    await press('Settings');

    expect(screen.getAllByText('…')).toHaveLength(2);
    expect(screen.queryByText('Den')).toBeNull();
  });

  it('close from the cross and from the page behind them', async () => {
    await showPage(<SignInSettings info={INFO} />);

    await press('Settings');
    await press('Close');
    expect(screen.queryByText('Interface language')).toBeNull();

    await press('Settings');
    fireEvent.click(screen.getAllByLabelText('Close')[0] ?? document.body);
    expect(screen.queryByText('Interface language')).toBeNull();
  });

  it('change the language of the screen at once', async () => {
    await showPage(<Speaking />);
    await press('Settings');

    await press(/^Interface language/);
    await press(/Français/, 'radio');

    expect(screen.getByText("Langue de l'interface")).toBeTruthy();
  });
});
