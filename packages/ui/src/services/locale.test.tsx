import { loadLocalePref, saveLocalePref as persistLocale } from '@kromatv/client';
import { createStyleTestHost } from '#ui/testing-style';

import { act } from '@testing-library/react';
import { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mapStore } from '#ui/map-store.fixture';
import { useLocale, useSetLocale } from './i18n';
import { LocaleProvider } from './locale.component';
import { useTimeReader } from './time-format';

function Probe() {
  return <>{useLocale()}</>;
}

function Clock() {
  return <>{useTimeReader().timeFormat ?? 'the language'}</>;
}

function fakeClient() {
  const client = {
    setLocale: vi.fn(),
    accounts: { updateLanguage: vi.fn(async () => undefined) },
  };
  return client as unknown as Parameters<typeof LocaleProvider>[0]['client'] & typeof client;
}

const deviceStore = mapStore();
const map = deviceStore.held;
const testHost = createStyleTestHost({ deviceStore });
const { render } = testHost;
const saveLocalePref = (locale: string | null) => persistLocale(locale, deviceStore);
function memoryStore() {
  map.clear();
  return map;
}

beforeEach(() => {
  memoryStore();
});

describe('the clock times are written on', () => {
  it.each([
    { account: '12h', languages: ['en-GB'], clock: '12h' },
    { account: null, languages: ['en-GB'], clock: '24h' },
    { account: undefined, languages: ['en'], clock: 'the language' },
  ] as const)('is $clock for $account on a device in $languages', (setup) => {
    vi.stubGlobal('navigator', { languages: setup.languages });

    const { container } = render(
      <LocaleProvider client={fakeClient()} accountLanguage="en" accountTimeFormat={setup.account}>
        <Clock />
      </LocaleProvider>,
    );

    expect(container.textContent).toBe(setup.clock);
  });
});

describe('LocaleProvider', () => {
  it('adopts the device override when signed out', () => {
    saveLocalePref('en');
    const { container } = render(
      <LocaleProvider client={fakeClient()}>
        <Probe />
      </LocaleProvider>,
    );
    expect(container.textContent).toBe('en');
  });

  it("prefers the account's language over the device override", () => {
    saveLocalePref('en');
    const { container } = render(
      <LocaleProvider client={fakeClient()} accountLanguage="fr">
        <Probe />
      </LocaleProvider>,
    );
    expect(container.textContent).toBe('fr');
  });

  it('adopts a language that arrives later (a profile switch)', () => {
    const client = fakeClient();
    const { container, rerender } = render(
      <LocaleProvider client={client}>
        <Probe />
      </LocaleProvider>,
    );
    rerender(
      <LocaleProvider client={client} accountLanguage="en">
        <Probe />
      </LocaleProvider>,
    );
    expect(container.textContent).toBe('en');
  });

  it('ignores a language the catalog does not have', () => {
    const { container } = render(
      <LocaleProvider client={fakeClient()} accountLanguage="klingon">
        <Probe />
      </LocaleProvider>,
    );
    expect(container.textContent).not.toBe('klingon');
  });

  it("keeps the client's Accept-Language in step", () => {
    const client = fakeClient();
    render(
      <LocaleProvider client={client} accountLanguage="en">
        <Probe />
      </LocaleProvider>,
    );
    expect(client.setLocale).toHaveBeenCalledWith('en');
  });

  it('has told the client before a child sees the new locale', () => {
    saveLocalePref('fr');
    const client = fakeClient();
    const seen: string[] = [];
    function Watcher() {
      const locale = useLocale();
      useEffect(() => {
        seen.push(`${locale}/${client.setLocale.mock.lastCall?.[0]}`);
      }, [locale]);
      return null;
    }
    const { rerender } = render(
      <LocaleProvider client={client}>
        <Watcher />
      </LocaleProvider>,
    );

    rerender(
      <LocaleProvider client={client} accountLanguage="en">
        <Watcher />
      </LocaleProvider>,
    );

    expect(seen.at(-1)).toBe('en/en');
  });

  it('works with no client at all', () => {
    saveLocalePref('en');
    const { container } = render(
      <LocaleProvider client={null}>
        <Probe />
      </LocaleProvider>,
    );
    expect(container.textContent).toBe('en');
  });

  it('mirrors the locale and its direction onto <html> only when asked', () => {
    document.documentElement.lang = '';
    document.documentElement.dir = 'rtl';
    render(
      <LocaleProvider client={fakeClient()} accountLanguage="en" syncDocumentLanguage>
        <Probe />
      </LocaleProvider>,
    );
    expect([document.documentElement.lang, document.documentElement.dir]).toEqual(['en', 'ltr']);
  });

  it('leaves <html lang> and <html dir> alone by default', () => {
    document.documentElement.lang = 'untouched';
    document.documentElement.dir = 'rtl';
    render(
      <LocaleProvider client={fakeClient()} accountLanguage="en">
        <Probe />
      </LocaleProvider>,
    );
    expect([document.documentElement.lang, document.documentElement.dir]).toEqual([
      'untouched',
      'rtl',
    ]);
  });

  it('saves the device language to an account that signs in after the first render', () => {
    saveLocalePref('en');
    const client = fakeClient();
    const onAccountChange = vi.fn();
    const { rerender } = render(
      <LocaleProvider client={client}>
        <Probe />
      </LocaleProvider>,
    );

    rerender(
      <LocaleProvider client={client} onAccountChange={onAccountChange}>
        <Probe />
      </LocaleProvider>,
    );

    expect(onAccountChange).toHaveBeenCalledWith('en');
    expect(client.accounts.updateLanguage).toHaveBeenCalledWith('en');
  });

  it('leaves an account that already has a language alone', () => {
    saveLocalePref('en');
    const client = fakeClient();
    const onAccountChange = vi.fn();

    render(
      <LocaleProvider client={client} accountLanguage="fr" onAccountChange={onAccountChange}>
        <Probe />
      </LocaleProvider>,
    );

    expect(onAccountChange).not.toHaveBeenCalled();
    expect(client.accounts.updateLanguage).not.toHaveBeenCalled();
  });

  it('tells the client the language of the device before anything else on mount', () => {
    saveLocalePref('en');
    const client = fakeClient();
    render(
      <LocaleProvider client={client}>
        <Probe />
      </LocaleProvider>,
    );

    expect(client.setLocale.mock.calls).toEqual([['en'], ['en']]);
  });

  it('tells a client that arrives late the language on screen', () => {
    saveLocalePref('en');
    const client = fakeClient();
    const { rerender } = render(
      <LocaleProvider client={null}>
        <Probe />
      </LocaleProvider>,
    );

    rerender(
      <LocaleProvider client={client}>
        <Probe />
      </LocaleProvider>,
    );

    expect(client.setLocale.mock.calls).toEqual([['en']]);
  });
});

describe('a language the person picks', () => {
  let pick: ReturnType<typeof useSetLocale>;
  function Picker() {
    const setLocale = useSetLocale();
    useEffect(() => {
      pick = setLocale;
    });
    return <Probe />;
  }

  it('is kept on the device, sent to the server and mirrored onto the page', () => {
    saveLocalePref('en');
    const client = fakeClient();
    const { container } = render(
      <LocaleProvider client={client} syncDocumentLanguage>
        <Picker />
      </LocaleProvider>,
    );

    act(() => pick('fr'));

    expect(container.textContent).toBe('fr');
    expect(loadLocalePref(deviceStore)).toBe('fr');
    expect(client.setLocale).toHaveBeenLastCalledWith('fr');
    expect(document.documentElement.lang).toBe('fr');
    expect(client.accounts.updateLanguage).not.toHaveBeenCalled();
  });

  it('follows the account, even when the server does not answer', async () => {
    const client = fakeClient();
    client.accounts.updateLanguage.mockRejectedValue(new Error('down'));
    const onAccountChange = vi.fn();
    const { container } = render(
      <LocaleProvider client={client} accountLanguage="en" onAccountChange={onAccountChange}>
        <Picker />
      </LocaleProvider>,
    );

    await act(async () => pick('fr'));

    expect(container.textContent).toBe('fr');
    expect(onAccountChange.mock.calls).toEqual([['fr']]);
    expect(client.accounts.updateLanguage.mock.calls).toEqual([['fr']]);
  });

  it('is told to the account before a server is reached', () => {
    const onAccountChange = vi.fn();
    render(
      <LocaleProvider client={null} accountLanguage="en" onAccountChange={onAccountChange}>
        <Picker />
      </LocaleProvider>,
    );

    act(() => pick('fr'));

    expect(onAccountChange).toHaveBeenCalledWith('fr');
  });
});
