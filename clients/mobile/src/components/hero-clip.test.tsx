import { createKromaClient } from '@kromatv/client';
import { UserId } from '@kromatv/client/accounts';
import { ItemId } from '@kromatv/client/media';
import { FlagsProvider } from '@kromatv/core/react';
import { I18nProvider, PreviewClipsProvider } from '@kromatv/ui';
import { createInputTestHost, press } from '@kromatv/ui/testing';
import { act, fireEvent, screen } from '@testing-library/react';
import { useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BrandFilmProvider, useBrandFilm } from '#mobile/lib/brand-film';
import { heroHeight } from '#mobile/lib/hero-height';
import { scrolled } from '#mobile/lib/reanimated.fixture';

const page = vi.hoisted(() => ({ cover: () => {} }));

vi.mock('expo-router', () => ({
  useIsFocused: () => {
    const [inFront, setInFront] = useState(true);
    page.cover = () => setInFront(false);
    return inFront;
  },
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => createKromaClient({ baseUrl: 'http://kroma.test' }),
}));

const { DetailHero } = await import('./detail-hero.component');
const { SOUND_ROOM } = await import('./hero-clip.component');

const host = createInputTestHost();
const media = HTMLMediaElement.prototype;
const ADA = { id: UserId.parse('ada'), audioLanguage: 'fr' };
const FILM = { item: ItemId.parse('f1') };
const PHONE = { width: 390, height: 844 };

let pause = vi.spyOn(media, 'pause');

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(media, 'play').mockResolvedValue();
  pause = vi.spyOn(media, 'pause').mockImplementation(() => {});
  vi.spyOn(media, 'load').mockImplementation(() => {});
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  Object.defineProperties(document.documentElement, {
    clientWidth: { configurable: true, value: PHONE.width },
    clientHeight: { configurable: true, value: PHONE.height },
  });
  window.dispatchEvent(new Event('resize'));
});

const hero = (at = 0) => (
  <I18nProvider locale="en">
    <FlagsProvider value={{ previewClips: true }}>
      <PreviewClipsProvider user={ADA} av1={false} first="silent">
        <DetailHero art={null} seed="f1" title="Dune" clip={FILM} scrollY={scrolled(at).scrollY} />
      </PreviewClipsProvider>
    </FlagsProvider>
  </I18nProvider>
);

const leadOverTitle = () => {
  const over = document.querySelector<HTMLElement>('[style*="height"]:has(+ * [role="heading"])');
  return Number.parseFloat(over?.style.height ?? '');
};

const BrandFilm = () => <button type="button" aria-label="end" onClick={useBrandFilm().end} />;

const clip = () => document.querySelector('video');

async function start() {
  await act(() => vi.advanceTimersByTimeAsync(1000));
  const film = clip();
  if (film) {
    fireEvent.playing(film);
  }
}

async function played(at = 0) {
  host.render(hero(at));
  await start();
}

describe('the clip over the artwork of a title page', () => {
  it('plays in the language of the profile, with the button of its sound', async () => {
    await played();

    expect(clip()?.src).toBe('http://kroma.test/api/items/f1/preview?audio=fr&quiet=true');
    expect(clip()?.muted).toBe(true);
    press("Play the clip's sound");
    expect(clip()?.muted).toBe(false);
    expect(screen.getByRole('button', { name: 'Mute the clip' })).toBeTruthy();
  });

  it('takes its button away at its end', async () => {
    await played();
    const film = clip();

    if (film) {
      fireEvent.ended(film);
    }

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('plays as long as half of its artwork is on screen, and waits past it', async () => {
    const half = heroHeight(PHONE) / 2;

    await played(half + 1);
    expect(clip()).toBeNull();
    await played(half);

    expect(clip()).not.toBeNull();
  });

  it('leaves the title where it was when the button comes over it', async () => {
    host.render(hero());
    const still = leadOverTitle();

    await start();

    expect(still - leadOverTitle()).toBe(SOUND_ROOM);
  });

  it('waits for the brand film to leave the app', async () => {
    host.render(
      <BrandFilmProvider>
        {hero()}
        <BrandFilm />
      </BrandFilmProvider>,
    );
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(clip()).toBeNull();

    press('end');
    await act(() => vi.advanceTimersByTimeAsync(1000));

    expect(clip()).not.toBeNull();
  });

  it('holds while another page is over this one', async () => {
    await played();
    pause.mockClear();

    act(() => page.cover());

    expect(pause).toHaveBeenCalledOnce();
  });
});
