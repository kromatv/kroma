import { act, fireEvent, screen } from '@testing-library/react';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { FIRST_DESIGN } from '../design/icon-design';
import { BELL, designOf } from '../design/icon-design.fixture';
import { iconSvg } from '../design/icon-svg';
import { measured, openPage, openStudio, pause, press } from './studio-page.fixture';

beforeAll(measured);

const paste = (text: string | null, onto: Element | Document = document) => {
  const event = new Event('paste', { bubbles: true });
  Object.assign(event, { clipboardData: text === null ? null : { getData: () => text } });
  act(() => {
    onto.dispatchEvent(event);
  });
};

it('says how to open it again when the command has stopped', async () => {
  await openPage(null);

  expect(screen.getByText('The studio has stopped')).toBeTruthy();
});

it.each([1440, 390])(
  'shows the module and everything that changes its icon, %i wide',
  async (width) => {
    await openStudio({ width, tagline: 'Beside each film' });

    expect(screen.getAllByText('Beside each film')).toHaveLength(2);
    expect(screen.getByLabelText(/^The icon\. Drag it/)).toBeTruthy();
    for (const name of ['Icon', 'Background', 'Finish']) {
      expect(screen.getByRole('heading', { name })).toBeTruthy();
    }
  },
);

const choose = async (name: string) => {
  await press('More');
  await act(async () => fireEvent.click(screen.getByRole('menuitem', { name })));
};

describe('saving', () => {
  it('sends nothing until something changes', async () => {
    const { saved } = await openStudio({ design: designOf() });
    await pause();

    expect(saved).toEqual([]);
    expect(screen.getByText('Each change is saved to icon.svg')).toBeTruthy();
  });

  it('sends one icon for changes that follow each other', async () => {
    const { saved, design } = await openStudio();

    await press('crimson');
    await press('Black');

    expect(await design()).toMatchObject({ ground: { ink: '#DC2626' }, ink: '#18181B' });
    expect(saved).toHaveLength(1);
    expect(screen.getByText('Saved to icon.svg')).toBeTruthy();
  });

  it('names the server kroma dev installs it on', async () => {
    await openStudio({ server: 'http://nas.local:4040' });

    await press('crimson');
    await pause();

    expect(screen.getByText('Saved. kroma dev installs it on nas.local:4040')).toBeTruthy();
  });

  it('says why an icon was not saved, and saves the next one', async () => {
    const { fetched, saved } = await openStudio();
    fetched.mockResolvedValueOnce(Response.json({ error: 'over 64 KB' }, { status: 422 }));

    await press('crimson');
    await pause();
    const said = screen.queryByText('Not saved: over 64 KB');
    await press('Black');
    await pause();

    expect(said).toBeTruthy();
    expect(saved).toHaveLength(1);
    expect(screen.getByText('Saved to icon.svg')).toBeTruthy();
  });
});

describe('with no module', () => {
  it('is kept by downloading it, from a button of its own', async () => {
    const link = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue(undefined);
    Object.assign(URL, { createObjectURL: () => 'blob:icon', revokeObjectURL: vi.fn() });
    const { saved } = await openStudio({ loose: true });

    await press('crimson');
    await pause();
    await press('Download');
    await press('More');

    expect(saved).toHaveLength(1);
    expect(screen.getByText('Download it to keep it')).toBeTruthy();
    expect(link.mock.contexts).toMatchObject([{ download: 'icon.svg', href: 'blob:icon' }]);
    expect(screen.queryByRole('menuitem', { name: 'Download the SVG' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Surprise me' })).toBeTruthy();
  });

  it('says why an icon could not be held', async () => {
    const { fetched } = await openStudio({ loose: true });
    fetched.mockResolvedValueOnce(Response.json({ error: 'over 64 KB' }, { status: 422 }));

    await press('crimson');
    await pause();

    expect(screen.getByText('Not saved: over 64 KB')).toBeTruthy();
  });
});

describe('undoing', () => {
  it('goes back to the file as it was opened, then forward again', async () => {
    const { desk, saved, design } = await openStudio({ design: designOf({ glyph: BELL }) });

    await press('crimson');
    await pause();
    await press('Undo');
    await pause();
    const undone = saved.at(-1);
    await press('Redo');

    expect(undone).toBe(desk.svg);
    expect(await design()).toMatchObject({ ground: { ink: '#DC2626' }, glyph: BELL });
  });

  it('puts back a file drawn elsewhere, letter for letter', async () => {
    const { desk, saved } = await openStudio({ svg: '<svg><path d="M1 1"/></svg>' });

    await press('crimson');
    await pause();
    await press('Undo');
    await pause();

    expect(saved).toHaveLength(2);
    expect(saved.at(-1)).toBe(desk.svg);
  });

  it('goes back to the first design of a module that had no icon', async () => {
    const { design } = await openStudio();

    await press('crimson');
    await pause();
    await press('Undo');

    expect(await design()).toEqual(FIRST_DESIGN);
  });

  it('listens to the keys, but not in a field', async () => {
    const { design } = await openStudio();
    await press('crimson');
    await press('Black');

    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'z', ctrlKey: true });
    fireEvent.keyDown(document.body, { key: 'z' });
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
    const undone = await design();
    fireEvent.keyDown(document.body, { key: 'Z', metaKey: true, shiftKey: true });

    expect(undone).toMatchObject({ ground: { ink: '#DC2626' }, ink: '#FFFFFF' });
    expect(await design()).toMatchObject({ ground: { ink: '#DC2626' }, ink: '#18181B' });
  });

  it('has nothing to do before the first change', async () => {
    const { saved } = await openStudio();

    fireEvent.keyDown(document.body, { key: 'z', metaKey: true });
    await pause();

    const disabled = ['Undo', 'Redo'].map((name) =>
      screen.getByRole('button', { name }).getAttribute('aria-disabled'),
    );
    expect(disabled).toEqual(['true', 'true']);
    expect(saved).toEqual([]);
  });
});

describe('the whole icon', () => {
  it('is drawn anew by a surprise', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { design } = await openStudio();

    await press('Surprise me');

    expect(await design()).toMatchObject({ shadow: 0, grain: 0.5 });
  });

  it('starts over, copies and downloads from the menu', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const link = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockReturnValue(undefined);
    Object.assign(URL, { createObjectURL: () => 'blob:icon', revokeObjectURL: vi.fn() });
    const { design } = await openStudio({ design: designOf({ glyph: BELL }) });

    await choose('Copy the SVG');
    await choose('Download the SVG');
    await choose('Start over');

    expect(writeText).toHaveBeenCalledWith(iconSvg(designOf({ glyph: BELL }), 'Notes'));
    expect(link.mock.contexts).toMatchObject([{ download: 'icon.svg', href: 'blob:icon' }]);
    expect(await design()).toEqual(FIRST_DESIGN);
  });

  it('is drawn anew by a surprise from the menu, where a narrow bar has no room', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const { design } = await openStudio({ loose: true, width: 390 });

    const beside = screen.queryByRole('button', { name: 'Surprise me' });
    await choose('Surprise me');

    expect(beside).toBeNull();
    expect(await design()).toMatchObject({ shadow: 0, grain: 0.5 });
  });

  it('takes an SVG pasted on the page, and leaves any other paste alone', async () => {
    const { design, saved } = await openStudio();

    paste(null);
    paste('a note');
    paste('<svg broken');
    paste('<svg><path d="M7 7"/></svg>', screen.getByRole('searchbox'));
    await pause();
    const before = saved.length;
    paste('<svg viewBox="0 0 8 8"><path d="M7 7"/></svg>');

    expect(before).toBe(0);
    expect(await design()).toMatchObject({ glyph: { name: 'pasted.svg', box: [0, 0, 8, 8] } });
  });
});
