import { describe, expect, it, vi } from 'vitest';
import { fakeEditor } from './asc.fixture';
import { pictures, putPages, putSubtitles, readPages } from './pages';
import { putShots } from './shots';
import { putSubtitle, putTexts } from './texts';

vi.mock('./texts', () => ({
  putTexts: vi.fn(async (_asc: unknown, _version: string, page: { locale: string }) => page.locale),
  putSubtitle: vi.fn(async (_asc: unknown, _app: string, line: { locale: string }) =>
    line.locale.startsWith('en'),
  ),
}));
vi.mock('./shots', () => ({ putShots: vi.fn(async () => 3) }));

const { asc } = fakeEditor({});

describe('readPages', () => {
  it('gives the news to the languages that have it', () => {
    const pages = readPages('ios', [{ locale: 'fr-FR', text: 'Nouveautés' }]);

    expect(pages.map((p) => [p.locale, p.texts.whatsNew])).toEqual([
      ['en-US', undefined],
      ['fr-FR', 'Nouveautés'],
    ]);
  });
});

describe('putPages', () => {
  it('writes every language and says how many pictures were sent', async () => {
    const pages = readPages('tvos');

    expect(await putPages(asc, 'v', pages)).toEqual(['en-US | 3 of 6', 'fr-FR | 3 of 6']);
    expect(pages.map(pictures)).toEqual([6, 6]);
    expect(vi.mocked(putTexts).mock.calls.map((c) => c[1])).toEqual(['v', 'v']);
    expect(vi.mocked(putShots).mock.calls.map((c) => c[1])).toEqual(['en-US', 'fr-FR']);
  });
});

describe('putSubtitles', () => {
  it('says which language has no page open', async () => {
    expect(await putSubtitles(asc, 'a')).toEqual([
      '- Subtitle, en-US: Your movies. Every screen.',
      '- Subtitle, fr-FR: no page open for changes',
    ]);
    expect(putSubtitle).toHaveBeenCalledTimes(2);
  });
});
