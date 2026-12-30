import { act, fireEvent, screen } from '@testing-library/react';
import { createInputTestHost } from '@kromatv/ui/testing';
import { AccessibilityInfo } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HeroSlide } from '#tv/features/catalog/home/hero-slides';
import { homeOnScreen } from '#tv/features/catalog/home/home.fixtures';
import { HERO_DWELL_MS } from '#tv/features/catalog/home/use-hero-pager.hook';
import { mediaCard, metadata } from '#tv/shared/media.fixtures';
import { HomeOpening } from './home-opening.component';

const host = createInputTestHost();
const CLIP_WAIT_MS = 2000;

const slide = (id: string, title: string, note: string | null = null): HeroSlide => ({
  entry: {
    type: 'movie',
    item: mediaCard({ id, title, metadata: metadata({ overview: `The story of ${title}.` }) }),
  },
  backdrop: `art:${id}`,
  badge: null,
  note,
});

const HEAT = slide('m1', 'Heat', 'Because you like heists');
const RONIN = slide('m2', 'Ronin');

function open(slides: HeroSlide[], flags: { previewClips?: boolean } = {}) {
  const presses = { onPlay: vi.fn(), onSelectEntry: vi.fn() };
  const opening = <HomeOpening slides={slides} maskInset={116} {...presses} />;
  host.render(homeOnScreen(opening, flags).drawn);
  return presses;
}

const press = (key: string) =>
  act(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });

const rest = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

const position = () => screen.getByRole('img', { name: /of 2$/ }).getAttribute('aria-label');

beforeEach(() => {
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});

describe("the home's opening on a television", () => {
  it('says what its title is, why it is there and what it is about', () => {
    open([HEAT]);

    expect(screen.getByRole('heading', { name: 'Heat' })).toBeTruthy();
    expect(screen.getByText('Because you like heists')).toBeTruthy();
    expect(screen.getByText('The story of Heat.')).toBeTruthy();
    expect(screen.queryByRole('img', { name: /of 1$/ })).toBeNull();
  });

  it('plays the title in view after the remote turned to it', async () => {
    const { onPlay } = open([HEAT, RONIN]);
    const before = position();

    await press('ArrowRight');
    await press('ArrowRight');
    fireEvent.click(screen.getByLabelText('Play'));

    expect(before).toBe('1 of 2');
    expect(position()).toBe('2 of 2');
    expect(onPlay).toHaveBeenCalledWith(expect.objectContaining({ id: 'm2' }));
  });

  it('turns to the title whose small picture is clicked', () => {
    open([HEAT, RONIN]);
    const [, ronin] = screen.getByRole('img', { name: '1 of 2' }).children;

    fireEvent.click(ronin?.lastElementChild ?? document.body);

    expect(position()).toBe('2 of 2');
  });

  it('turns by itself while the remote rests on its buttons', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    open([HEAT, RONIN]);

    await rest(HERO_DWELL_MS);

    expect(position()).toBe('2 of 2');
  });

  it('keeps its room before the server has answered', () => {
    open([]);

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('plays the clip of its title, and turns as that ends', async () => {
    const film = HTMLMediaElement.prototype;
    vi.spyOn(film, 'play').mockResolvedValue();
    vi.spyOn(film, 'pause').mockImplementation(() => {});
    vi.spyOn(film, 'load').mockImplementation(() => {});
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    open([HEAT, RONIN], { previewClips: true });
    await rest(CLIP_WAIT_MS);
    const clip = document.querySelector('video');
    const src = clip?.getAttribute('src');

    fireEvent.playing(clip ?? document.body);
    await rest(HERO_DWELL_MS * 2);
    const during = position();
    fireEvent.ended(clip ?? document.body);
    await rest(0);

    expect(src).toBe('film:m1');
    expect(during).toBe('1 of 2');
    expect(position()).toBe('2 of 2');
  });
});
