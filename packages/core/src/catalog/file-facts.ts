import type { AudioTrack, MediaItem } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import { channelLabel } from '../format/format';
import { hdrLabel } from '../format/picture-label';
import { langName } from '../i18n/lang-labels';

/** One thing to know about the file a title plays: "Sound", "5.1 surround". */
export interface FileFact {
  label: string;
  value: string;
}

const PICTURES: readonly (readonly [width: number, name: string])[] = [
  [3800, '4K'],
  [1900, 'Full HD'],
  [1260, 'HD'],
];
const SURROUND = 6;
const STEREO = 2;
const NAMED = 4;

type Played = Pick<MediaItem, 'video' | 'audio' | 'audioTracks' | 'subtitles'>;

function picture({ video }: Played): string | null {
  if (!video?.width) {
    return null;
  }
  const { width, height } = video;
  const named = PICTURES.find(([least]) => width >= least)?.[1] ?? `${height ?? width}p`;
  return [named, hdrLabel(video)].filter(Boolean).join(', ');
}

function sound(t: Translate, audio: AudioTrack | null): string | null {
  const channels = audio?.channels ?? 0;
  if (channels === STEREO) {
    return t('content.soundStereo');
  }
  const layout = channelLabel(channels);
  return layout && channels >= SURROUND ? t('content.soundSurround', { channels: layout }) : layout;
}

function languages(
  t: Translate,
  tracks: readonly Readonly<{ language: string | null }>[],
): string | null {
  const names = [...new Set(tracks.map(({ language }) => langName(t, language)))].filter(
    (name) => name !== null,
  );
  const said = names.slice(0, NAMED).join(', ');
  const rest = names.length - NAMED;
  return rest > 0 ? t('content.namesAndMore', { names: said, count: rest }) : said || null;
}

/** What the file a title plays offers, in words, each left out where the file does not say: its
 *  picture, its sound, and the languages it is heard and read in. */
export function fileFacts(t: Translate, item: Played): FileFact[] {
  const told = [
    { label: t('content.fieldPicture'), value: picture(item) },
    { label: t('content.fieldSound'), value: sound(t, item.audio) },
    { label: t('content.fieldLanguages'), value: languages(t, item.audioTracks) },
    { label: t('content.fieldSubtitles'), value: languages(t, item.subtitles) },
  ];
  return told.flatMap(({ label, value }) => (value ? [{ label, value }] : []));
}
