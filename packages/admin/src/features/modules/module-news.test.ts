import { describe, expect, it } from 'vitest';
import { newsOf, updateNote } from '#admin/features/modules/module-news';
import { catalogRow, heldModule } from '#admin/features/modules/module-store.fixture';

type Told = Parameters<typeof catalogRow>[1];

const listed = (told: Told) => catalogRow('a.b', told);
const held = (news?: Record<string, string>) => heldModule('a.b', { news });

const OLD = { '2026-12-20': 'Gives way.' };
const BOTH = { ...OLD, '2026-12-26': 'Opens at once.' };

describe('newsOf', () => {
  it('reads the catalog first, the newest first, in the language asked for', () => {
    const entry = listed({
      news: BOTH,
      translations: { fr: { news: { '2026-12-26': "S'ouvre aussitôt." } } },
    });

    expect(newsOf({ installed: held(OLD), entry }, 'fr')).toEqual([
      { date: '2026-12-26', text: "S'ouvre aussitôt." },
      { date: '2026-12-20', text: 'Gives way.' },
    ]);
  });

  it('reads the installed manifest where the catalog tells of nothing', () => {
    const installed = held(OLD);

    expect(newsOf({ installed, entry: listed({}) }, 'en')).toHaveLength(1);
    expect(newsOf({ installed, entry: undefined }, 'en')).toHaveLength(1);
    expect(newsOf({ installed: undefined, entry: undefined }, 'en')).toEqual([]);
  });
});

describe('updateNote', () => {
  it('is the newest change the installed version does not tell of', () => {
    const entry = listed({ news: BOTH });

    expect(updateNote({ installed: held(OLD), entry }, 'en')).toBe('Opens at once.');
    expect(updateNote({ installed: held(), entry }, 'en')).toBe('Opens at once.');
  });

  it('is nothing for an update that tells of nothing new', () => {
    const entry = listed({ news: OLD });

    expect(updateNote({ installed: held(OLD), entry }, 'en')).toBeNull();
    expect(updateNote({ installed: held(), entry: listed({}) }, 'en')).toBeNull();
  });
});
