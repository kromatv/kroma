import { afterEach, describe, expect, it, vi } from 'vitest';
import { plusScreens } from './plus-screens';

const locale = vi.hoisted(() => ({ current: 'en' }));
vi.mock('#site/lib/i18n', () => ({ getLocale: () => locale.current }));

afterEach(() => {
  locale.current = 'en';
});

describe('plusScreens', () => {
  it('shows KROMA in French to a French reader, and in English to everybody else', () => {
    const english = plusScreens();
    expect(english.phone).toMatch(/phone-en/);
    expect(english.television).toMatch(/television-en/);

    locale.current = 'fr';
    expect(plusScreens().phone).toMatch(/phone-fr/);

    locale.current = 'de';
    expect(plusScreens()).toBe(english);
  });
});
