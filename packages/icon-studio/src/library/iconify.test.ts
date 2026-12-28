import { expect, it, vi } from 'vitest';
import { iconifyDrawing, iconifyPicture, iconsOfSet, searchIconify } from './iconify';

const refused = async () => new Response('', { status: 503 });
const offline = async () => Promise.reject(new Error('no network'));

const answering = (body: unknown) => vi.fn(async (_url: string) => Response.json(body));

it('draws an icon in the box its set gives, or its own', async () => {
  const fetcher = answering({
    width: 24,
    height: 24,
    icons: { home: { body: '<path d="M1 1"/>' }, wide: { body: '<g/>', width: 40 } },
  });

  const home = await iconifyDrawing('mdi:home', fetcher);
  const wide = await iconifyDrawing('mdi:wide', fetcher);

  expect(fetcher).toHaveBeenCalledWith('https://api.iconify.design/mdi.json?icons=home');
  expect(home).toEqual({
    kind: 'drawing',
    name: 'mdi:home',
    body: '<path d="M1 1"/>',
    box: [0, 0, 24, 24],
  });
  expect(wide?.box).toEqual([0, 0, 40, 24]);
});

it('takes sixteen for the side a set leaves out, as Iconify does', async () => {
  const drawing = await iconifyDrawing('a:b', answering({ icons: { b: { body: '<g/>' } } }));

  expect(drawing?.box).toEqual([0, 0, 16, 16]);
});

it('draws nothing for a name its set does not have', async () => {
  expect(await iconifyDrawing('mdi:nothing', answering({ icons: {} }))).toBeNull();
});

it('searches every set', async () => {
  const fetcher = answering({ icons: ['mdi:home', 'ph:house'], total: 2 });

  expect(await searchIconify(' my home ', fetcher)).toEqual(['mdi:home', 'ph:house']);
  expect(fetcher).toHaveBeenCalledWith('https://api.iconify.design/search?query=my+home&limit=200');
});

it('lists the icons of one set once each, whatever their category', async () => {
  const fetcher = answering({
    uncategorized: ['a'],
    categories: { one: ['b', 'c'], two: ['c'] },
  });

  expect(await iconsOfSet('mdi', fetcher)).toEqual(['mdi:a', 'mdi:b', 'mdi:c']);
  expect(await iconsOfSet('mdi', answering({ prefix: 'mdi' }))).toEqual([]);
});

it('says what still works when Iconify cannot be reached', async () => {
  await expect(searchIconify('home', refused)).rejects.toThrow('only the Tabler icons');
  await expect(iconsOfSet('x', offline)).rejects.toThrow('api.iconify.design did not answer');
});

it('links to the picture of an icon in a colour', () => {
  expect(iconifyPicture('mdi:home', '#FFFFFF')).toBe(
    'https://api.iconify.design/mdi/home.svg?color=%23FFFFFF',
  );
});
