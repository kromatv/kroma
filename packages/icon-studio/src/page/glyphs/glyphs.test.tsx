import { act, fireEvent, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { BELL, designOf } from '../../design/icon-design.fixture';
import { measured, openStudio, pause, press } from '../studio-page.fixture';

let answerLate: (answer: Response) => void = () => undefined;

beforeAll(measured);

const choose = async (name: string) => {
  await act(async () => fireEvent.click(screen.getByRole('radio', { name })));
  await pause();
};

const search = async (words: string) => {
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: words } });
  await pause();
};

const found = () =>
  screen
    .getAllByRole('button')
    .map((button) => button.getAttribute('aria-label') ?? '')
    .filter((name) => name.includes(':') && !name.includes('#'));

const manyBrands = () =>
  Response.json({ uncategorized: Array.from({ length: 200 }, (_, at) => `brand-${at}`) });

const iconify = (url: string) => {
  if (url.includes('/search')) {
    return Response.json({ icons: ['mdi:home', 'mdi:lost'] });
  }
  return url.includes('/collection')
    ? Response.json({ uncategorized: ['netflix', 'plex'] })
    : Response.json({ icons: { home: { body: '<path d="M9 9"/>' } } });
};

const drop = async (text: string, name = 'logo.svg') => {
  const input = document.querySelector('input[type="file"]');
  if (!input) {
    throw new Error('nowhere to drop a file');
  }
  const file = new File([text], name, {
    type: name.endsWith('.svg') ? 'image/svg+xml' : 'image/png',
  });
  Object.assign(file, { text: async () => text });
  await act(async () => fireEvent.change(input, { target: { files: [file] } }));
  await pause();
};

describe('the Tabler icons', () => {
  it('open on the usual ones and put the one picked on the icon', async () => {
    const { design } = await openStudio({ design: designOf({ glyph: BELL }) });
    const all = found();

    await press('tabler:movie');

    expect(all).toEqual(expect.arrayContaining(['tabler:bell', 'tabler:movie', 'tabler:plus']));
    expect(await design()).toMatchObject({ glyph: { name: 'tabler:movie' } });
    expect(screen.getByRole('button', { name: 'tabler:movie' }).getAttribute('aria-pressed')).toBe(
      'true',
    );
  });

  it('are found by what they show, filled ones too', async () => {
    await openStudio();

    await search('cinema');
    const film = found();
    await search('bell');
    const bells = found();
    await search('zebra');

    expect(film).toEqual(['tabler:movie']);
    expect(bells).toEqual(['tabler:bell', 'tabler:bell-filled']);
    expect(screen.getByText('No icon goes by that name.')).toBeTruthy();
  });
});

describe('the icons of Iconify', () => {
  it('are the brands, narrowed by name', async () => {
    await openStudio({ answers: iconify });

    await choose('Brands');
    const brands = found();
    await search('net flix');

    expect(brands).toEqual(['simple-icons:netflix', 'simple-icons:plex']);
    expect(found()).toEqual(['simple-icons:netflix']);
  });

  it('come from every set for a word, asked for once it is typed', async () => {
    const { design, fetched } = await openStudio({ answers: iconify });

    await choose('All sets');
    const invited = screen.queryByText(/^Type a word to search/);
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'ho' } });
    await search('home');
    await press('mdi:home');

    expect(invited).toBeTruthy();
    expect(await design()).toMatchObject({ glyph: { name: 'mdi:home' } });
    expect(fetched.mock.calls.filter(([url]) => url.includes('/search'))).toHaveLength(1);
  });

  it('say so when one has no drawing, until another is picked', async () => {
    await openStudio({ answers: iconify });
    await choose('All sets');
    await search('home');

    await press('mdi:lost');
    const said = screen.queryByText('mdi:lost has no drawing');
    await press('mdi:home');

    expect(said).toBeTruthy();
    expect(screen.queryByText('mdi:lost has no drawing')).toBeNull();
  });

  it('are those of the source chosen last, whichever answers first', async () => {
    const late = new Promise<Response>((answer) => {
      answerLate = answer;
    });
    await openStudio({ answers: (url) => (url.includes('/collection') ? late : iconify(url)) });

    await choose('Brands');
    await choose('All sets');
    await search('home');
    answerLate(manyBrands());
    await pause();

    expect(found()).toEqual(['mdi:home', 'mdi:lost']);
  });

  it('say that the search failed when nothing says why', async () => {
    const wordless = Object.assign(new Response(), { json: vi.fn().mockRejectedValue(null) });
    await openStudio({ answers: () => wordless });

    await choose('Brands');

    expect(screen.getByText('the search failed')).toBeTruthy();
  });

  it('say that Iconify cannot be reached', async () => {
    const { fetched } = await openStudio();

    await choose('Brands');
    const listed = screen.queryByText(/^api\.iconify\.design did not answer/);
    fetched.mockResolvedValueOnce(Response.json({ icons: ['mdi:home'] }));
    await choose('All sets');
    await search('home');
    await press('mdi:home');

    expect(listed).toBeTruthy();
    expect(screen.getByText(/api\.iconify\.design did not answer/)).toBeTruthy();
  });
});

describe('letters', () => {
  it('are drawn as they are typed, in the weight chosen', async () => {
    const { design } = await openStudio();
    await choose('Letters');
    const field = screen.getByRole('textbox', { name: 'Letters' });

    await choose('Medium');
    fireEvent.change(field, { target: { value: 'TV' } });
    const medium = await design();
    fireEvent.blur(field);
    await choose('Black');

    expect(medium?.glyph).toEqual({ kind: 'letters', text: 'TV', weight: '500' });
    expect((await design())?.glyph).toEqual({ kind: 'letters', text: 'TV', weight: '900' });
  });

  it('open on those the icon has, and say what they may be', async () => {
    const glyph = { kind: 'letters', text: 'K', weight: '700' } as const;
    const { saved } = await openStudio({ design: designOf({ glyph }) });
    const field = screen.getByRole('textbox', { name: 'Letters' });
    const before = field.getAttribute('value');

    fireEvent.change(field, { target: { value: 'été' } });
    await pause();

    expect(before).toBe('K');
    expect(screen.getByText('One to three letters, without accents')).toBeTruthy();
    expect(saved).toEqual([]);
  });
});

describe('a drawing of one own', () => {
  it('goes on the icon', async () => {
    const { design } = await openStudio();
    await choose('Your SVG');

    await drop('<svg viewBox="0 0 8 8"><path d="M1 1"/></svg>');

    expect(await design()).toMatchObject({ glyph: { name: 'logo.svg', box: [0, 0, 8, 8] } });
  });

  it('is refused with the reason when it is not one', async () => {
    const { saved } = await openStudio();
    await choose('Your SVG');

    await drop('<svg><script/></svg>');
    const active = document.body.textContent;
    await drop('picture', 'photo.png');

    expect(active).toContain('script');
    expect(screen.getByText('Only an SVG file can go in an icon')).toBeTruthy();
    expect(saved).toEqual([]);
  });
});

it('shows more icons as the list is scrolled', async () => {
  await openStudio({ answers: manyBrands });
  await choose('Brands');
  const first = found().length;
  const grid = screen.getByRole('button', { name: 'simple-icons:brand-0' }).parentElement;

  fireEvent.scroll(grid?.parentElement?.parentElement ?? document.body);
  await pause();

  expect(first).toBe(180);
  expect(found()).toHaveLength(200);
});
