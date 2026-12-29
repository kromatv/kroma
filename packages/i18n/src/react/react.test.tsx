import { act, render, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { describe, expect, it } from 'vitest';
import { createI18n } from '../i18n';
import { useLocale, useScopedT, useT } from './context';
import { I18nProvider } from './provider.component';

function build() {
  return createI18n({
    catalogs: { en: { greeting: 'Hi' }, fr: { greeting: 'Bonjour' } },
    defaultLocale: 'en',
  });
}

function mount(i18n: ReturnType<typeof build>, locale: string, Probe: () => React.ReactNode) {
  return render(
    <I18nProvider i18n={i18n} locale={locale}>
      <Probe />
    </I18nProvider>,
  );
}

function Bare() {
  return <>{useT()('greeting')}</>;
}

describe('I18nProvider', () => {
  it('translates in the locale it is given', () => {
    const i18n = build();

    const { container } = mount(i18n, 'fr', () => <>{useT()('greeting')}</>);

    expect(container.textContent).toBe('Bonjour');
  });

  it('hands the locale down', () => {
    const i18n = build();

    const { container } = mount(i18n, 'fr', () => <>{useLocale()}</>);

    expect(container.textContent).toBe('fr');
  });

  it('throws outside a provider rather than translating into nothing', () => {
    expect(() => render(<Bare />)).toThrow(/within <I18nProvider>/);
  });
});

describe('a view already drawn', () => {
  it('stays on screen while a catalog another chunk announced is on its way', async () => {
    const i18n = build();
    const page = () => (
      <Suspense fallback="blank">
        <I18nProvider i18n={i18n} locale="en">
          <Bare />
        </I18nProvider>
      </Suspense>
    );
    const { container, rerender } = render(page());

    i18n.register('nav', { en: () => new Promise(() => undefined) });
    rerender(page());

    expect(container.textContent).toBe('Hi');
  });

  it('stays on screen when a part of it appears meanwhile', () => {
    const i18n = build();
    const page = (rows: number) => (
      <I18nProvider i18n={i18n} locale="en">
        <Suspense fallback="blank">
          {Array.from({ length: rows }, (_, row) => (
            <Bare key={row} />
          ))}
        </Suspense>
      </I18nProvider>
    );
    const { container, rerender } = render(page(1));
    i18n.drawn();
    i18n.register('nav', { en: () => new Promise(() => undefined) });

    rerender(page(2));

    expect(container.textContent).toBe('HiHi');
  });

  it('waits for the catalogs of the language it changes to', async () => {
    const i18n = build();
    i18n.register('nav', { fr: () => new Promise(() => undefined) });
    const page = (locale: string) => (
      <I18nProvider i18n={i18n} locale={locale}>
        <Suspense fallback="blank">
          <Bare />
        </Suspense>
      </I18nProvider>
    );
    const { container, rerender } = render(page('en'));

    rerender(page('fr'));

    expect(container.querySelector('*')).toBeNull();
    expect(container.textContent).toContain('blank');
  });
});

function ScopedRows() {
  const tOf = useScopedT();
  return <>{['a', 'b'].map((id) => tOf(id)('label')).join('/')}</>;
}

describe('a catalog added after first paint', () => {
  it('reaches a scoped translator without a remount', () => {
    const i18n = build();

    const { container } = mount(i18n, 'en', () => <>{useT('mod')('own')}</>);
    expect(container.textContent).toBe('own');

    act(() => void i18n.add('mod', { en: { own: 'Mine' } }));

    expect(container.textContent).toBe('Mine');
  });

  it('redraws in words that have just landed once what was under way is done', async () => {
    const i18n = build();
    const { container } = mount(i18n, 'en', () => <>{useT('mod')('own')}</>);

    i18n.add('mod', { en: { own: 'Mine' } });
    await Promise.resolve();

    expect(container.textContent).toBe('own');
    await waitFor(() => expect(container.textContent).toBe('Mine'));
  });

  it('leaves an unscoped translator alone', () => {
    const i18n = build();

    const { container } = mount(i18n, 'en', () => <>{useT()('greeting')}</>);
    act(() => void i18n.add('mod', { en: { greeting: 'Yo' } }));

    expect(container.textContent).toBe('Hi');
  });

  it('reaches a factory rendering rows from several scopes', () => {
    const i18n = build();
    i18n.add('a', { en: { label: 'A' } });

    const { container } = mount(i18n, 'en', ScopedRows);
    expect(container.textContent).toBe('A/label');

    act(() => void i18n.add('b', { en: { label: 'B' } }));

    expect(container.textContent).toBe('A/B');
  });

  it('disappears again when its scope is disposed', () => {
    const i18n = build();
    const dispose = i18n.add('mod', { en: { own: 'Mine' } });

    const { container } = mount(i18n, 'en', () => <>{useT('mod')('own')}</>);
    expect(container.textContent).toBe('Mine');

    act(() => dispose());

    expect(container.textContent).toBe('own');
  });
});
