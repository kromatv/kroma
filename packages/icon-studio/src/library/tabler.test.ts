import { expect, it } from 'vitest';
import { isTabler, searchTabler, tablerDrawing, type TablerIcons } from './tabler';

const ICONS: TablerIcons = {
  outline: {
    'bell-off': 'M1 1',
    alarm: 'M2 2',
    bell: 'M3 3',
    doorbell: 'M4 4',
    dots: '<path d="M5 5" fill="currentColor"/>',
  },
  filled: { bell: 'M6 6' },
  words: { alarm: 'time bell', bell: 'ring', dots: 'more' },
};

it('draws an outline with round lines in the ink', () => {
  expect(tablerDrawing(ICONS, 'bell')).toEqual({
    kind: 'drawing',
    name: 'tabler:bell',
    body: '<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M3 3"/>',
    box: [0, 0, 24, 24],
  });
});

it('fills a filled icon', () => {
  expect(tablerDrawing(ICONS, 'tabler:bell-filled')).toMatchObject({
    name: 'tabler:bell-filled',
    body: '<path fill="currentColor" d="M6 6"/>',
  });
});

it('keeps the paint a part has of its own', () => {
  expect(tablerDrawing(ICONS, 'dots')?.body).toMatch(
    /^<g fill="none" [^>]*><path d="M5 5" fill="currentColor"\/><\/g>$/,
  );
});

it.each(['nothing', 'alarm-filled', 'tabler:'])('draws nothing for %s', (name) => {
  expect(tablerDrawing(ICONS, name)).toBeNull();
});

it('finds the closest names first, then the words', () => {
  expect(searchTabler(ICONS, ' Bell ')).toEqual([
    'tabler:bell',
    'tabler:bell-off',
    'tabler:bell-filled',
    'tabler:doorbell',
    'tabler:alarm',
  ]);
});

it('finds a name written with spaces, and nothing for an unknown word', () => {
  expect(searchTabler(ICONS, 'bell off')).toEqual(['tabler:bell-off']);
  expect(searchTabler(ICONS, 'zebra')).toEqual([]);
});

it('lists every outline for no words at all', () => {
  expect(searchTabler(ICONS, '')).toHaveLength(5);
});

it('tells its own names from those of another set', () => {
  expect(['bell', 'tabler:bell', 'mdi:bell'].map(isTabler)).toEqual([true, true, false]);
});
