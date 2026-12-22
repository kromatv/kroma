import { sealJson } from '@kromatv/seal/test';
import { describe, expect, it } from 'vitest';
import { noticeOf } from './push-notice';

const KEY = { id: 'V3VvUBxM5kA', key: 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8' };
const KEPT = JSON.stringify([{ ...KEY, server: '', endpoint: 'https://push.test/abc' }]);
const FACELESS = { body: '', image: undefined, tag: undefined, renotify: false, actions: [] };

const keys = (text: string | null) => ({ read: () => Promise.resolve(text) });
const pushed = (message: unknown) => ({ json: () => message });

describe('noticeOf', () => {
  it('shows what a clear push says', async () => {
    const message = { title: 'Ready to watch', body: 'Dune', imageUrl: '/p.jpg', id: 'n1' };

    const { title, options } = await noticeOf(pushed(message), keys(null));

    expect(title).toBe('Ready to watch');
    expect(options).toMatchObject({ body: 'Dune', image: '/p.jpg', tag: 'n1', renotify: true });
  });

  it('replaces the banner of the same group before the one of the same row', async () => {
    const { options } = await noticeOf(pushed({ id: 'n1', groupKey: 'dune' }), keys(null));

    expect(options.tag).toBe('dune');
  });

  it('opens a sealed push with the key it names', async () => {
    const sealed = await sealJson(KEY, JSON.stringify({ title: 'Ready to watch' }));

    const { title } = await noticeOf(pushed({ sealed }), keys(KEPT));

    expect(title).toBe('Ready to watch');
  });

  it('says only who a push is from when its key is gone', async () => {
    const sealed = await sealJson(KEY, JSON.stringify({ title: 'Ready to watch' }));

    const { title, options } = await noticeOf(pushed({ sealed }), keys(null));

    expect(title).toBe('KROMA');
    expect(options).toMatchObject(FACELESS);
  });

  it('says only who a push is from when it carried nothing', async () => {
    const { title, options } = await noticeOf(null, keys(null));

    expect(title).toBe('KROMA');
    expect(options).toMatchObject(FACELESS);
  });

  it('keeps every button for the click and shows the first two', async () => {
    const actions = ['a', 'b', 'c'].map((id) => ({ id, label: id.toUpperCase() }));

    const { options } = await noticeOf(pushed({ id: 'n1', link: '/', actions }), keys(null));

    expect(options.actions).toEqual([
      { action: 'a', title: 'A' },
      { action: 'b', title: 'B' },
    ]);
    expect(options.data).toMatchObject({ id: 'n1', link: '/', actions });
  });
});
