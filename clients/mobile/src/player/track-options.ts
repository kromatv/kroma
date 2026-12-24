import type { AudioTrack, MediaItem } from '@kromatv/client/media';
import {
  audioTrackBrief,
  audioTrackLabel,
  audioTracksOf,
  langBase,
  langName,
  refineTrackLang,
} from '@kromatv/core';
import type { useT } from '#mobile/lib/i18n';
import type { Engine } from './engine';
import type { SubView } from './subtitle-tracks';
import type { Subtitles } from './use-subtitles.hook';

export interface AudioOption {
  index: number;
  prefCode: string | null;
  label: string;
  /** The label without the codec, for a row too narrow for it all. */
  brief: string;
}

type Translate = ReturnType<typeof useT>;
type NativeAudio = Engine['localAudio'][number];

// The language refined by the variant in the track's title ('fre' + "VFF …" ->
// 'fr-FR'), so picking the France dub never auto-picks the Quebec one on the
// next title.
function streamedOption(t: Translate, track: AudioTrack, position: number): AudioOption {
  return {
    index: track.index,
    prefCode: refineTrackLang(track.language, track.title),
    label: audioTrackLabel(t, track) ?? `#${position + 1}`,
    brief: audioTrackBrief(t, track) ?? `#${position + 1}`,
  };
}

// What the server knows of a track of the file: the one track of its language,
// or the one at its place when the language says nothing more. A place whose
// language contradicts the file's is no match.
function knownTrack(
  native: NativeAudio,
  position: number,
  known: readonly AudioTrack[],
): AudioTrack | undefined {
  const language = langBase(native.language);
  const inPlace = known[position];
  if (!language) {
    return inPlace;
  }
  const matches = known.filter((track) => langBase(track.language) === language);
  if (matches.length === 1) {
    return matches[0];
  }
  return langBase(inPlace?.language) === language ? inPlace : undefined;
}

function nativeLabel(t: Translate, native: NativeAudio, position: number): string {
  return (
    native.name?.trim() ||
    native.label?.trim() ||
    langName(t, native.language) ||
    `#${position + 1}`
  );
}

function localOption(
  t: Translate,
  native: NativeAudio,
  { index, metadata }: { index: number; metadata: AudioTrack | undefined },
): AudioOption {
  return {
    index,
    prefCode: refineTrackLang(native.language, native.name || metadata?.title || native.label),
    label: audioTrackLabel(t, metadata) ?? nativeLabel(t, native, index),
    brief: audioTrackBrief(t, metadata) ?? nativeLabel(t, native, index),
  };
}

/** The audio tracks to pick from: the server's while the title streams, the
 * file's own once it is downloaded. */
export function audioOptions(
  engine: Pick<Engine, 'offline' | 'localAudio'>,
  item: MediaItem,
  t: Translate,
): AudioOption[] {
  const known = audioTracksOf(item);
  if (!engine.offline) {
    return distinguishOptions(
      t,
      known.map((track, position) => streamedOption(t, track, position)),
    );
  }
  const aligned = engine.localAudio.length === known.length;
  return distinguishOptions(
    t,
    engine.localAudio.map((native, index) =>
      localOption(t, native, {
        index,
        metadata: aligned ? knownTrack(native, index, known) : undefined,
      }),
    ),
  );
}

function distinguishOptions<T extends { index: number; label: string }>(
  t: Translate,
  options: T[],
): T[] {
  const counts = new Map<string, number>();
  for (const option of options) {
    counts.set(option.label, (counts.get(option.label) ?? 0) + 1);
  }
  return options.map((option) =>
    (counts.get(option.label) ?? 0) > 1
      ? {
          ...option,
          label: `${option.label} · ${t('player.subtitleTrack', { number: option.index + 1 })}`,
        }
      : option,
  );
}

export function subtitleOptions(t: Translate, tracks: SubView[]) {
  return distinguishOptions(
    t,
    tracks.map((track) => ({ ...track, label: subtitleRowLabel(t, track) })),
  );
}

function subtitleName(t: Translate, { label, language, index }: SubView): string {
  return label?.trim() || langName(t, language) || `#${index + 1}`;
}

/** The title the file gives a track, unless it only repeats the name. */
function ownSubtitleTitle({ title }: SubView, name: string): string | undefined {
  const own = title?.trim();
  return own?.toLocaleLowerCase() === name.toLocaleLowerCase() ? undefined : own;
}

export function subtitleRowLabel(t: Translate, track: SubView): string {
  const name = subtitleName(t, track);
  const saysForced = /forced|forc[ée]/i.test(track.title ?? '');
  return [
    name,
    ownSubtitleTitle(track, name),
    track.forced && !saysForced ? t('player.subForced') : undefined,
    track.generated ? t('player.subAiBadge') : undefined,
  ]
    .filter(Boolean)
    .join(' · ');
}

export function subtitleLabel(subs: Subtitles, t: Translate): string {
  if (subs.active === null) {
    return t('player.subtitlesOff');
  }
  const track = subtitleOptions(t, subs.tracks).find((s) => s.index === subs.active);
  return track ? track.label : `#${(subs.active ?? 0) + 1}`;
}

/** What a subtitle's row says under its name. A first request can sit through a
 * server-side extraction of the whole file, so it says so instead of looking
 * dead; a broken track says unavailable. */
export function subNote(t: Translate, subs: Subtitles, index: number): string | undefined {
  if (subs.failed.has(index)) {
    return t('error.subtitleUnavailable');
  }
  if (subs.active === index && subs.loading) {
    return t('player.subPreparing');
  }
  return undefined;
}

export function qualityBadge(item: MediaItem): string {
  const v = item.video;
  if (!v) {
    return '';
  }
  const res = v.height ? `${v.height}p` : null;
  const codec = v.codec ? v.codec.toUpperCase() : null;
  const parts = [res, codec, v.hdr ? 'HDR' : null].filter(Boolean);
  return parts.length ? ` · ${parts.join(' ')}` : '';
}

/** A speed as its row and its choices name it. */
export function speedLabel(t: Translate, rate: number): string {
  return rate === 1 ? t('player.normalSpeed') : `${rate}×`;
}
