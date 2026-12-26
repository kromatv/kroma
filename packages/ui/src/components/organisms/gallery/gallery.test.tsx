import { fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { breakpoint } from '#ui/core/tokens';
import { PRESS_GUARD_MS } from '#ui/lib/press/press-guard';
import { onScreen, sizedBy } from '#ui/testing';
import { createStyleTestHost } from '#ui/testing-style';
import { Gallery } from './gallery.component';
import { PAGES } from './gallery.fixtures';

const PHONE = 390;

const STAGE = { width: 800, height: 600 };

const styleHost = createStyleTestHost();

beforeAll(() => sizedBy(() => STAGE));

afterEach(() => {
  styleHost.pinDesignWidth();
});

const show = (pages: readonly { name: string; src: string }[] = PAGES) =>
  styleHost.render(
    onScreen(
      <Gallery.Root label="Screenshots">
        {pages.map((page) => (
          <Gallery.Item key={page.name} src={page.src} alt={page.name} />
        ))}
      </Gallery.Root>,
    ),
  );

const tile = (name: string) => screen.getByRole('button', { name });

const openSettled = (name: string) => {
  vi.useFakeTimers({ toFake: ['Date'] });
  fireEvent.click(tile(name));
  vi.setSystemTime(Date.now() + PRESS_GUARD_MS);
};

function frameOf(picture: Element): string | undefined {
  let node = picture.parentElement;
  while (node && getComputedStyle(node).width !== `${STAGE.width}px`) {
    node = node.parentElement;
  }
  return node ? `${getComputedStyle(node).width} ${getComputedStyle(node).height}` : undefined;
}

const drawnWidthAt = (width: number) => {
  styleHost.pinDesignWidth(width);
  const { unmount } = show();
  const frame = tile('The history').closest('div');
  const drawn = frame ? getComputedStyle(frame).width : '';
  unmount();
  return drawn;
};

describe('<Gallery>', () => {
  it('shows each picture as one control, named by what it shows', () => {
    show();

    expect(screen.getAllByRole('button').map((one) => one.getAttribute('aria-label'))).toEqual(
      PAGES.map((page) => page.name),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens the picture that is pressed, and says which of them it is', () => {
    show();

    fireEvent.click(tile('Pairing a bridge'));

    const viewer = within(screen.getByRole('dialog'));
    expect(viewer.getByText('Screenshots')).toBeTruthy();
    expect(viewer.getByText('2 / 4')).toBeTruthy();
  });

  it('steps to the next picture and back', () => {
    show();
    openSettled(PAGES[1].name);

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    const forward = screen.queryByText('3 / 4');
    vi.setSystemTime(Date.now() + PRESS_GUARD_MS);
    fireEvent.click(screen.getByRole('button', { name: 'Previous' }));

    expect(forward).toBeTruthy();
    expect(screen.getByText('2 / 4')).toBeTruthy();
  });

  it('goes no further than the last picture', () => {
    show(PAGES.slice(0, 2));
    openSettled(PAGES[0].name);

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));

    expect(screen.getByText('2 / 2')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next' }).getAttribute('aria-disabled')).toBe('true');
  });

  it.each([
    { window: 'a tall window', height: 900, frame: '800px 500px' },
    { window: 'a window too short for them', height: 640, frame: '800px 400px' },
  ])('fits the pictures in $window', async ({ height, frame }) => {
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(height);
    fireEvent(window, new Event('resize'));
    show(PAGES.slice(0, 2));
    openSettled(PAGES[1].name);

    const pictures = await within(screen.getByRole('dialog')).findAllByRole('img');

    expect(pictures.map((picture) => picture.getAttribute('alt'))).toEqual([
      PAGES[0].name,
      PAGES[1].name,
    ]);
    expect(pictures.map((picture) => frameOf(picture))).toEqual([frame, frame]);
  });

  it('counts nothing when there is one picture', () => {
    show(PAGES.slice(0, 1));

    fireEvent.click(tile(PAGES[0].name));

    expect(screen.queryByText('1 / 1')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Next' })).toBeNull();
  });

  it('closes on its button', () => {
    show();
    openSettled('The history');

    fireEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('draws smaller pictures on a phone', () => {
    expect([drawnWidthAt(breakpoint.lg), drawnWidthAt(PHONE)]).toEqual(['400px', '272px']);
  });
});
