import { describe, expect, it } from 'vitest';
import {
  attachTiers,
  GROUP_ORDER,
  glyphFor,
  groupBy,
  matches,
  orderStories,
  slug,
  TIER_ORDER,
  tierFor,
} from './registry';
import { type Story, story } from './story';

describe('slug', () => {
  it('cuts a name at its case changes', () => {
    expect(slug('ProgressRing')).toBe('progress-ring');
  });

  it('strips diacritics rather than turning them into separators', () => {
    expect(slug('Icônes')).toBe('icones');
  });
});

describe('tierFor', () => {
  it('reads the atomic level out of the file path, because the folder IS the claim', () => {
    expect(tierFor('../components/atoms/button/button.stories.tsx')).toBe('Atoms');
    expect(tierFor('../components/molecules/field/field.stories.tsx')).toBe('Molecules');
    expect(tierFor('../components/organisms/rail/rail.stories.tsx')).toBe('Organisms');
    expect(tierFor('../components/templates/tv-stage/tv-stage.stories.tsx')).toBe('Templates');
    expect(tierFor('./foundations/colors.stories.tsx')).toBe('Foundations');
  });

  it('names an unplaced story rather than guessing at it', () => {
    expect(tierFor('../somewhere/else.stories.tsx')).toBe('Other');
  });

  it('lists the levels in the order the design system builds them up', () => {
    expect(TIER_ORDER.slice(0, 5)).toEqual([
      'Foundations',
      'Atoms',
      'Molecules',
      'Organisms',
      'Templates',
    ]);
  });
});

const make = (tier: string, group: string, name: string) =>
  ({ id: slug(name), tier, group, name }) as Story;

describe('orderStories', () => {
  it('sorts by functional group first, so every input sits in one section', () => {
    const sorted = orderStories([
      make('Organisms', 'Media', 'Rail'),
      make('Molecules', 'Input', 'Field'),
      make('Atoms', 'Input', 'Switch'),
      make('Foundations', 'Foundations', 'Colors'),
      make('Atoms', 'Actions', 'Button'),
    ]);
    expect(sorted.map((entry) => entry.name)).toEqual([
      'Colors',
      'Button',
      'Field',
      'Switch',
      'Rail',
    ]);
  });

  it('ignores the atomic level entirely: it is for kit editors, not the reader', () => {
    const sorted = orderStories([
      make('Organisms', 'Actions', 'Menu'),
      make('Atoms', 'Actions', 'Button'),
    ]);
    expect(sorted.map((entry) => entry.name)).toEqual(['Button', 'Menu']);
    expect(GROUP_ORDER).toContain('Brand');
  });

  it('files the conversation section after the display one', () => {
    const sorted = orderStories([
      make('Molecules', 'Media', 'Card'),
      make('Molecules', 'Conversation', 'Bubble'),
      make('Molecules', 'Display', 'Badge'),
    ]);
    expect(sorted.map((entry) => entry.group)).toEqual(['Display', 'Conversation', 'Media']);
  });

  it('puts an unlisted group last, alphabetically, instead of silently dropping it', () => {
    const sorted = orderStories([
      make('Atoms', 'Zzz unknown', 'Thing'),
      make('Atoms', 'Brand', 'Logo'),
    ]);
    expect(sorted.map((entry) => entry.group)).toEqual(['Brand', 'Zzz unknown']);
  });

  it('sorts a story whose tier was never attached instead of crashing', () => {
    const orphan = { id: 'orphan', group: 'Media', name: 'Orphan' } as Story;
    expect(() => orderStories([orphan, make('Atoms', 'Actions', 'Button')])).not.toThrow();
  });
});

describe('attachTiers', () => {
  const stories = [
    story({ name: 'Button', group: 'Actions', render: () => null }),
    story({ name: 'Card', group: 'Media', render: () => null }),
  ];

  it('attaches the level each story’s own path implies', () => {
    const paths = [
      '../components/atoms/button/button.stories.tsx',
      '../components/molecules/card/card.stories.tsx',
    ];
    expect(attachTiers(stories, paths).map((entry) => entry.tier)).toEqual(['Atoms', 'Molecules']);
  });

  it('leaves a story the bundler listed no path for unplaced rather than crashing', () => {
    const paths = ['./foundations/colors.stories.tsx'];
    expect(attachTiers(stories, paths).map((entry) => entry.tier)).toEqual([
      'Foundations',
      'Other',
    ]);
  });
});

describe('groupBy', () => {
  const rows = [
    { group: 'Actions', name: 'Button' },
    { group: 'Input', name: 'Field' },
    { group: 'Actions', name: 'Chip' },
  ];

  it('keeps encounter order, which after `orderStories` is already the sorted one', () => {
    expect(groupBy(rows, (row) => row.group).map(({ key }) => key)).toEqual(['Actions', 'Input']);
  });

  it('gathers everything that shares a key, however far apart the two sit', () => {
    const grouped = groupBy(rows, (row) => row.group);
    expect(grouped[0]?.items.map((row) => row.name)).toEqual(['Button', 'Chip']);
    expect(grouped[1]?.items.map((row) => row.name)).toEqual(['Field']);
  });

  it('groups nothing into nothing', () => {
    expect(groupBy([], (row: { group: string }) => row.group)).toEqual([]);
  });
});

describe('glyphFor', () => {
  it('names a section the tree and the palette both know', () => {
    expect(glyphFor('Guides')).toBe('book');
    expect(glyphFor('Input')).toBe('forms');
  });

  it('marks the conversation section with the speech glyph', () => {
    expect(glyphFor('Conversation')).toBe('messages');
  });

  it('falls back to a neutral mark rather than drawing nothing', () => {
    expect(glyphFor('Something a host invented')).toBe('square');
  });
});

describe('matches', () => {
  const built = { ...story({ name: 'Poster card', group: 'Media', render: () => null }) };

  it('takes every story while the search box is empty', () => {
    expect(matches(built, '')).toBe(true);
  });

  it('reads the name, the group and the atomic level, case-insensitively', () => {
    const placed = { ...built, tier: 'Molecules' };
    expect(matches(placed, 'poSTer')).toBe(true);
    expect(matches(placed, 'MEDIA')).toBe(true);
    expect(matches(placed, 'molecul')).toBe(true);
    expect(matches(placed, 'switch')).toBe(false);
  });

  it('finds a story by another name it is known by', () => {
    const known = story({ name: 'Drawer', group: 'Overlays', aka: ['Sheet'], render: () => null });
    expect(matches(known, 'shee')).toBe(true);
  });

  it('searches a story whose tier was never attached instead of crashing', () => {
    const orphan = { id: 'orphan', group: 'Media', name: 'Orphan' } as Story;
    expect(matches(orphan, 'orphan')).toBe(true);
    expect(matches(orphan, 'atoms')).toBe(false);
  });
});
