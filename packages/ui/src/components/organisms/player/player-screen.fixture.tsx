import type { ReactNode, Ref } from 'react';
import type { View } from 'react-native';
import { I18nProvider } from '#ui/services/i18n';
import { DEFAULT_SUB_APPEARANCE } from './lib/subtitle-appearance';
import type { CreditsCardItem } from './parts/credits-card';
import type { PostPlayItem } from './parts/post-play';
import type { UpNextData, UpNextItem } from './parts/up-next-sheet';
import { Player } from './player.component';
import { fakeController } from './player.fixture';
import { NO_GEN } from './player.fixtures';
import {
  type PlayerCloseDetails,
  type PlayerController,
  type PlayerFlags,
  WEB_FLAGS,
} from './types';

export const NO_UP_NEXT: UpNextData = { nextEpisodes: [], recommendations: [] };

export const media = (
  <Player.Media key="media">
    <video data-testid="surface">
      <track kind="captions" />
    </video>
  </Player.Media>
);

export interface PlayerSetup {
  onClose?: (details: PlayerCloseDetails) => void;
  controller?: PlayerController;
  flags?: PlayerFlags;
  ref?: Ref<View>;
  onPlayNext?: () => void;
  nextTitle?: CreditsCardItem;
  upNext?: UpNextData;
  postPlay?: PostPlayItem;
  onGoHome?: () => void;
  onPlayItem?: (item: UpNextItem) => void;
}

const nothing = () => {};

export const noTile = () => null;

/** A web player, unless `flags` says otherwise, with every setting written down, and `children` beside them. */
export function player(children: ReactNode, over: PlayerSetup = {}) {
  return (
    <I18nProvider locale="en">
      <Player.Root
        ref={over.ref}
        controller={over.controller ?? fakeController()}
        flags={over.flags ?? WEB_FLAGS}
        title="Blade Runner 2049"
        onClose={over.onClose ?? nothing}
      >
        <Player.Title>Blade Runner 2049</Player.Title>
        <Player.Transport tileAt={noTile} />
        <Player.Subtitles
          appearance={DEFAULT_SUB_APPEARANCE}
          onAppearanceChange={nothing}
          gen={NO_GEN}
        />
        <Player.UpNext data={over.upNext ?? NO_UP_NEXT} onPlay={over.onPlayItem} />
        <Player.Credits next={over.nextTitle} onPlay={over.onPlayNext} />
        <Player.PostPlay item={over.postPlay ?? null} onHome={over.onGoHome} />
        {children}
      </Player.Root>
    </I18nProvider>
  );
}
