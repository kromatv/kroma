import { describe, expect, it, vi } from 'vitest';
import { UnreadCatalogs } from './deferred';

const alone = (locale: string) => [locale];

describe('catalogs nobody read yet', () => {
  it('gives a namespace the first time one of its keys is asked, and nothing after', () => {
    const nav = vi.fn(() => ({ 'nav.home': 'Home' }));
    const unread = new UnreadCatalogs({ en: { nav } }, alone);

    const taken = [unread.take('en', 'nav.home'), unread.take('en', 'nav.back')];

    expect(taken).toEqual([{ en: { 'nav.home': 'Home' } }, null]);
    expect(nav).toHaveBeenCalledOnce();
  });

  it('gives nothing to an instance that has none', () => {
    expect(new UnreadCatalogs({}, alone).take('en', 'nav.home')).toBeNull();
  });
});
