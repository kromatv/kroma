import type { KromaClient } from '@kromatv/client';
import type { User, UserId } from '@kromatv/client/accounts';
import type { ItemId, MediaCard, PreviewChoice, ShowId } from '@kromatv/client/media';
import { useFlag } from '@kromatv/core/react';
import { createContext, type ReactNode, useContext, useMemo, useState } from 'react';
import { z } from 'zod';
import type { PreviewClipProps } from '#ui/components/atoms/preview-clip';
import { type DeviceStore, useDeviceStore } from '#ui/lib/device/device-store';
import { WEB } from '#ui/lib/platform';
import { useExchangeSettled } from './exchange-settled.hook';

/** The title a clip is of. An episode has none of its own: ask for its show. */
export type PreviewedTitle = { item: ItemId } | { show: ShowId };

/** Whose clip stands for `title`: its own, or its show's for an episode. */
export function previewedTitle({
  id,
  kind,
  showId,
}: Pick<MediaCard, 'id' | 'kind' | 'showId'>): PreviewedTitle | null {
  if (kind !== 'episode') {
    return { item: id };
  }
  return showId ? { show: showId } : null;
}

/** How clips play for a profile: with their sound, without it, or not at all. */
export const CLIP_MODES = ['sound', 'silent', 'off'] as const;
export type ClipMode = (typeof CLIP_MODES)[number];

export interface PreviewClips {
  /** Whether the server has clips at all, which is when a profile is given the choice. */
  offered: boolean;
  mode: ClipMode;
  choose: (mode: ClipMode) => void;
  /** Whether a clip is heard: `mode`, unless the browser refused it. */
  sound: boolean;
}

interface PreviewClipsProviderProps {
  /** Who watches: the choice is theirs, and a clip speaks their language. */
  user: Pick<User, 'id' | 'audioLanguage'> | null;
  /** Whether this device decodes AV1 well enough to be sent the lighter clip. */
  av1: boolean;
  /** How clips play for a profile that has not chosen yet. */
  first: ClipMode;
  children: ReactNode;
}

type Clips = PreviewClips & { wanted: PreviewChoice; onSilenced: () => void };

const nothing = () => undefined;

const Context = createContext<Clips>({
  offered: false,
  mode: 'off',
  choose: nothing,
  sound: false,
  wanted: {},
  onSilenced: nothing,
});

const keyOf = (profile: UserId | null) => `kroma.previews.${profile ?? ''}`;

function kept(store: DeviceStore | null, profile: UserId | null): ClipMode | undefined {
  try {
    return z.enum(CLIP_MODES).safeParse(store?.getItem(keyOf(profile))).data;
  } catch {
    return undefined;
  }
}

function keep(store: DeviceStore | null, { profile, mode }: Choice): void {
  try {
    store?.setItem(keyOf(profile), mode);
  } catch {
    return;
  }
}

interface Choice {
  profile: UserId | null;
  mode: ClipMode;
}

function useChoice(profile: UserId | null, first: ClipMode) {
  const store = useDeviceStore();
  const [chosen, setChosen] = useState<Choice | null>(null);
  const mode = chosen?.profile === profile ? chosen.mode : (kept(store, profile) ?? first);
  const choose = useMemo(
    () => (next: ClipMode) => {
      keep(store, { profile, mode: next });
      setChosen({ profile, mode: next });
    },
    [store, profile],
  );
  return { mode, choose };
}

/** Says below it whether preview clips play, how, and in which language. */
export function PreviewClipsProvider({
  user,
  av1,
  first,
  children,
}: Readonly<PreviewClipsProviderProps>) {
  const offered = useFlag('previewClips');
  const audio = user?.audioLanguage;
  const { mode, choose } = useChoice(user?.id ?? null, first);
  const [silenced, setSilenced] = useState(false);
  const clips = useMemo(
    () => ({
      offered,
      mode,
      choose: (next: ClipMode) => {
        setSilenced(false);
        choose(next);
      },
      sound: mode === 'sound' && !silenced,
      wanted: { av1, audio, quiet: WEB },
      onSilenced: () => setSilenced(true),
    }),
    [offered, mode, choose, silenced, av1, audio],
  );
  return <Context.Provider value={clips}>{children}</Context.Provider>;
}

/** The choice a settings screen and a sound button offer. */
export function usePreviewClips(): PreviewClips {
  return useContext(Context);
}

/** What `<PreviewClip>` plays for a title, and nothing where no clip may play: its own
 * clip, or scenes KV1 reads from the film until that one is made. Nothing either while the
 * session opens: an address read then has no ticket, and the server refuses it. */
export function usePreviewClip(
  client: KromaClient,
  title: PreviewedTitle | null,
): Pick<PreviewClipProps, 'src' | 'live' | 'sound' | 'onSilenced'> {
  const { offered, mode, sound, wanted, onSilenced } = useContext(Context);
  const hasKv1 = useFlag('kv1');
  const isSettled = useExchangeSettled(client);
  const played = offered && mode !== 'off' && isSettled ? title : null;
  return {
    src: played && addressOf(client, played, wanted),
    live: hasKv1 && played ? liveAddressOf(client, played, wanted) : null,
    sound,
    onSilenced,
  };
}

function addressOf(client: KromaClient, title: PreviewedTitle, wanted: PreviewChoice): string {
  return 'item' in title
    ? client.media.previewUrl(title.item, wanted)
    : client.media.showPreviewUrl(title.show, wanted);
}

function liveAddressOf(client: KromaClient, title: PreviewedTitle, wanted: PreviewChoice): string {
  return 'item' in title
    ? client.media.livePreviewUrl(title.item, wanted)
    : client.media.showLivePreviewUrl(title.show, wanted);
}
