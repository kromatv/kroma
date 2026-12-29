import { UserId } from '@kromatv/client/accounts';
import { FlagsProvider } from '@kromatv/core/react';
import { PreviewClipsProvider } from '@kromatv/ui';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { beforeEach, expect, it, vi } from 'vitest';
import {
  heldFilm,
  showOnTitlePage,
  titleServer,
  wantedFilm,
} from '#web/features/catalog/detail/title-stage.fixture';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { press } from '#web/shared/lib/providers/page-stage.fixture';
import type { TitleView } from '#web/shared/lib/catalog/title-view';
import { TitleOpening } from '#web/features/catalog/detail/pages/title-opening.component';
import { TitleHero } from './title-hero.component';

const media = HTMLMediaElement.prototype;
const ADA = { id: UserId.parse('ada'), audioLanguage: 'fr' };

beforeEach(() => {
  titleServer();
  vi.spyOn(media, 'play').mockResolvedValue();
  vi.spyOn(media, 'pause').mockImplementation(() => {});
  vi.spyOn(media, 'load').mockImplementation(() => {});
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});

const show = (view: TitleView, Top = TitleHero) =>
  showOnTitlePage(
    <FlagsProvider value={{ previewClips: true }}>
      <PreviewClipsProvider user={ADA} av1={false} first="silent">
        <Top view={view} busy={false} onPlay={vi.fn()} onRequest={vi.fn()} together={() => null} />
      </PreviewClipsProvider>
    </FlagsProvider>,
  );

const clip = () => document.querySelector('video');

async function played() {
  await waitFor(() => expect(clip()?.getAttribute('src')).toBeTruthy(), { timeout: 4000 });
  const film = clip();
  if (film) {
    fireEvent.playing(film);
  }
}

it.each([
  ['the page', TitleHero],
  ['the new page', TitleOpening],
])('plays the clip of a film over the artwork of %s, with its sound button', async (_, Top) => {
  await show(heldFilm({ playable: mediaItem({ id: 'f1' }) }), Top);
  await played();

  expect(clip()?.src).toContain('/api/items/f1/preview?audio=fr');
  await press("Play the clip's sound");

  expect(clip()?.muted).toBe(false);
  expect(screen.getByRole('button', { name: 'Mute the clip' })).toBeTruthy();
});

it('has no clip for a title the library does not hold', async () => {
  await show(wantedFilm());
  await new Promise((resolve) => setTimeout(resolve, 1100));

  expect(clip()).toBeNull();
});
