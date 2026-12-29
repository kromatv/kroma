import { fireEvent, screen } from '@testing-library/react';
import { AccessibilityInfo, Animated } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { breakpoint } from '#ui/core/tokens';
import { mouse } from '#ui/mouse.fixture';
import { declared, layout, measuring, onScreen } from '#ui/testing';
import { createStyleTestHost } from '#ui/testing-style';
import { Slideshow } from './slideshow.component';
import { FILMS, Films } from './slideshow.fixtures';

const WIDTH = 400;

const styleHost = createStyleTestHost();

afterEach(() => {
  styleHost.pinDesignWidth();
});

function show(slides = FILMS.length) {
  const { container } = styleHost.render(onScreen(<Films slides={slides} />));
  layout(measuring(container), { width: WIDTH, height: 320 });
  return container;
}

const readAloud = () =>
  FILMS.filter((film) =>
    screen.queryAllByText(film).some((name) => name.closest('[aria-hidden="true"]') === null),
  );

const drawn = () => FILMS.filter((film) => screen.queryAllByText(film).length > 0);

const at = (by: number) => ({ clientX: 200 + by, clientY: 100 });

function swipe(by: number) {
  const slideshow = screen.getByLabelText('Tonight');
  mouse('mousedown', slideshow, { ...at(0), button: 0, stamp: 1000 });
  mouse('mousemove', slideshow, { ...at(Math.sign(by) * 10), buttons: 1, stamp: 1010 });
  mouse('mousemove', document.body, { ...at(by), buttons: 1, stamp: 2000 });
  mouse('mouseup', document.body, { ...at(by), stamp: 4000 });
}

const masks = (root: Element) =>
  [...root.querySelectorAll('div')].filter((node) => declared(node, 'mask-image')).length;

describe('<Slideshow>', () => {
  it('reads aloud the slide in view, and draws the one on each side', () => {
    show();

    expect(readAloud()).toEqual(['The Lighthouse']);
    expect(drawn()).toEqual(['The Lighthouse', 'Northern Pass', 'The Last Train']);
  });

  it('turns at a swipe, and back at a swipe the other way', () => {
    show();

    swipe(-260);
    const turned = readAloud();
    swipe(260);

    expect(turned).toEqual(['Northern Pass']);
    expect(readAloud()).toEqual(['The Lighthouse']);
  });

  it('has nothing more to draw for the slide a finger lets go of until it is in place', () => {
    const underWay = { start: () => undefined, stop: () => undefined, reset: () => undefined };
    show();
    vi.spyOn(Animated, 'timing').mockReturnValue(underWay);

    swipe(-260);
    const onItsWay = drawn();
    swipe(-10);

    expect(onItsWay).toEqual(['The Lighthouse', 'Northern Pass', 'The Last Train']);
    expect(drawn()).toEqual(['The Lighthouse', 'Northern Pass', 'A Summer in Lisbon']);
  });

  it('goes on from the first slide to the last', () => {
    show();

    swipe(260);

    expect(readAloud()).toEqual(['The Last Train']);
  });

  it('follows the page it is given', () => {
    show();

    fireEvent.click(screen.getByRole('button', { name: 'Next film' }));

    expect(readAloud()).toEqual(['Northern Pass']);
  });

  it('has nothing to turn to with a lone slide', () => {
    show(1);

    swipe(-260);

    expect(drawn()).toEqual(['The Lighthouse']);
    expect(readAloud()).toEqual(['The Lighthouse']);
  });

  it('brings a picture in behind a soft edge, and fades it in place on a television', () => {
    const wiped = masks(show());
    styleHost.pinDesignWidth(breakpoint.tv);

    expect(wiped).toBe(3);
    expect(masks(show())).toBe(0);
  });

  it('fades in place for someone who asked for less motion', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);

    const container = show();

    await vi.waitFor(() => expect(masks(container)).toBe(0));
  });

  it('answers a press on the picture, with no stop of its own', () => {
    const open = vi.fn();
    styleHost.render(
      onScreen(
        <Slideshow.Root count={1} page={0} onPageChange={() => undefined}>
          <Slideshow.Pictures onPress={open}>{() => <hr />}</Slideshow.Pictures>
        </Slideshow.Root>,
      ),
    );
    const area = document.querySelector('[aria-hidden="true"][tabindex="-1"]');

    fireEvent.click(area ?? document.body);

    expect(open).toHaveBeenCalledOnce();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
