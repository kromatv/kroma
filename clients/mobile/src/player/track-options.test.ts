import type { AudioTrack, MediaItem } from '@kromatv/client/media';
import type { AudioTrack as LocalAudioTrack } from 'expo-video';
import { describe, expect, it } from 'vitest';
import type { useT } from '#mobile/lib/i18n';
import type { Engine } from './engine';
import {
  audioCandidates,
  audioOptions,
  qualityBadge,
  subNote,
  subtitleLabel,
  subtitleRowLabel,
  subtitleOptions,
} from './track-options';
import type { SubView } from './subtitle-tracks';
import type { Subtitles } from './use-subtitles.hook';

const NAMES: Record<string, string> = {
  'lang.fr': 'Français',
  'lang.fr-FR': 'Français (France)',
  'lang.en': 'Anglais',
  'player.subtitlesOff': 'Désactivés',
  'player.subForced': 'Forcés',
  'player.subAiBadge': 'IA',
  'player.subPreparing': 'Préparation',
  'error.subtitleUnavailable': 'Indisponible',
};
const t = ((key: string, params?: Record<string, unknown>) =>
  key === 'player.subtitleTrack'
    ? `Piste ${String(params?.number)}`
    : (NAMES[key] ?? key)) as ReturnType<typeof useT>;

const track = (fields: Partial<AudioTrack>): AudioTrack => ({
  index: 0,
  codec: 'eac3',
  channels: 6,
  language: 'fra',
  title: null,
  default: false,
  ...fields,
});

const item = (tracks: AudioTrack[]): MediaItem =>
  ({ audioTracks: tracks, audio: tracks[0] ?? null }) as MediaItem;

const VAGUE = { language: '', label: '', name: '', isDefault: false, autoSelect: false };

const engine = (fields: Partial<Engine>): Engine =>
  ({ offline: false, localAudio: [], ...fields }) as Engine;

const optionsOffline = (localAudio: Partial<LocalAudioTrack>[], tracks: AudioTrack[]) =>
  audioOptions(
    { offline: true, localAudio: localAudio.map((native) => ({ id: '', ...VAGUE, ...native })) },
    item(tracks),
    t,
  );

const labelsOffline = (localAudio: Partial<LocalAudioTrack>[], tracks: AudioTrack[]) =>
  optionsOffline(localAudio, tracks).map(({ label }) => label);

const named = (fields: Partial<SubView>) =>
  subtitleRowLabel(t, { index: 2, language: null, url: '', ...fields });

const subs = (fields: Partial<Subtitles>): Subtitles =>
  ({ tracks: [], active: null, loading: false, failed: new Set<number>(), ...fields }) as Subtitles;

describe('the audio picker while streaming from the server', () => {
  it('keeps the stream index the server knows the track by', () => {
    const options = audioOptions(engine({}), item([track({ index: 3 })]), t);

    expect(options[0].index).toBe(3);
  });

  it('refines the language by the variant in the title, so a dub is remembered', () => {
    const options = audioOptions(engine({}), item([track({ title: 'VFF 5.1' })]), t);

    expect(options[0].prefCode).toBe('fr-FR');
  });

  it('falls back to a numbered label when the track says nothing at all', () => {
    const options = audioOptions(
      engine({}),
      item([track({ language: null, codec: '', channels: null })]),
      t,
    );

    expect(options[0]).toMatchObject({ label: '#1', brief: '#1' });
  });

  it('leaves the codec out of the brief', () => {
    const options = audioOptions(engine({}), item([track({ title: 'VFF' })]), t);

    expect(options[0]).toMatchObject({ label: 'VFF · 5.1 · EAC3', brief: 'VFF · 5.1' });
  });
});

describe('the audio picker over an offline download', () => {
  it('numbers the tracks the way the local file does, not the way the server did', () => {
    const local = [{ language: 'fra', label: 'VF' }, { language: 'eng' }] as LocalAudioTrack[];

    const options = audioOptions(
      engine({ offline: true, localAudio: local }),
      item([track({ index: 7 }), track({ index: 9, language: 'eng' })]),
      t,
    );

    expect(options.map((o) => o.index)).toEqual([0, 1]);
  });

  it('borrows the server label when the two track lists line up', () => {
    const local = [{ language: 'fra', label: 'track 1' }] as LocalAudioTrack[];

    const options = audioOptions(
      engine({ offline: true, localAudio: local }),
      item([track({ title: 'Français VFF' })]),
      t,
    );

    expect(options[0].label).toBe('Français VFF · 5.1 · EAC3');
  });

  it('matches languages when AVPlayer returns the same tracks in another order', () => {
    const local = [
      { language: 'eng', label: 'English' },
      { language: 'fra', label: 'French' },
    ] as LocalAudioTrack[];
    const options = audioOptions(
      engine({ offline: true, localAudio: local }),
      item([track({ language: 'fra', title: 'VFF' }), track({ index: 1, language: 'eng' })]),
      t,
    );
    expect(options[0].label).toBe('Anglais · 5.1 · EAC3');
    expect(options[1].label).toBe('VFF · 5.1 · EAC3');
    expect(options[1].prefCode).toBe('fr-FR');
  });

  it('reads the local label when the counts disagree, since the pairing is a guess', () => {
    const local = [{ language: 'fra', label: 'VF' }, { language: 'eng' }] as LocalAudioTrack[];

    const options = audioOptions(
      engine({ offline: true, localAudio: local }),
      item([track({ title: 'Français VFF' })]),
      t,
    );

    expect(options.map((o) => o.label)).toEqual(['VF', 'Anglais']);
  });

  it('numbers a local track that carries neither label nor language', () => {
    const local = [{ language: null, label: '  ' }] as unknown as LocalAudioTrack[];

    const options = audioOptions(engine({ offline: true, localAudio: local }), item([]), t);

    expect(options[0].label).toBe('#1');
  });
});

describe('the audio tracks a pick is told apart by', () => {
  const local = [
    { ...VAGUE, id: 'a', language: 'fr', label: 'French' },
    { ...VAGUE, id: 'b', name: 'Commentary' },
  ];

  it('are the server’s own while the title streams', () => {
    const known = [track({ index: 0, language: 'fre', title: 'VFF' })];

    expect(audioCandidates(engine({}), item(known))).toEqual(known);
  });

  it('are named by the server where the download holds every track', () => {
    const known = [
      track({ index: 0, language: 'fre', title: 'VFF' }),
      track({ index: 1, language: 'eng', title: null }),
    ];

    expect(audioCandidates(engine({ offline: true, localAudio: local }), item(known))).toEqual([
      { index: 0, language: 'fr', title: 'VFF' },
      { index: 1, language: 'eng', title: 'Commentary' },
    ]);
  });

  it('are named by the file where the download holds only some of them', () => {
    expect(audioCandidates(engine({ offline: true, localAudio: local }), item([]))).toEqual([
      { index: 0, language: 'fr', title: 'French' },
      { index: 1, language: undefined, title: 'Commentary' },
    ]);
  });
});

describe('a local track the file does not name well', () => {
  it('takes the track at its place when it names no language', () => {
    const labels = labelsOffline([{ language: '' }], [track({ title: 'VFF' })]);

    expect(labels).toEqual(['VFF · 5.1 · EAC3']);
  });

  it('takes the track at its place when two share its language', () => {
    const labels = labelsOffline(
      [{ language: 'fra' }, { language: 'fra' }],
      [track({ title: 'VFF' }), track({ index: 1, title: 'VFQ' })],
    );

    expect(labels).toEqual(['VFF · 5.1 · EAC3', 'VFQ · 5.1 · EAC3']);
  });

  it('takes no track of another language', () => {
    const labels = labelsOffline([{ language: 'eng' }], [track({ title: 'VFF' })]);

    expect(labels).toEqual(['Anglais']);
  });

  it('goes by its name before its label', () => {
    const labels = labelsOffline([{ name: ' Director ', label: 'Track' }], []);

    expect(labels).toEqual(['Director']);
  });

  it('is as brief as its name when the server knows no such track', () => {
    const options = optionsOffline([{ name: 'Director' }], []);

    expect(options[0].brief).toBe('Director');
  });

  it('borrows the brief of the track it lines up with', () => {
    const options = optionsOffline([{ language: 'fra' }], [track({ title: 'VFF' })]);

    expect(options[0].brief).toBe('VFF · 5.1');
  });
});

describe('the name of a subtitle', () => {
  it('is its number when nothing names it', () => {
    expect(named({})).toBe('#3');
  });

  it('says a title once when it repeats the name', () => {
    expect(named({ label: 'English', title: 'ENGLISH' })).toBe('English');
  });

  it('says forced once when the title says it', () => {
    expect(named({ label: 'French', title: 'Forcé', forced: true })).toBe('French · Forcé');
  });

  it('says forced and generated after the title', () => {
    expect(named({ label: 'French', title: 'Signs', forced: true, generated: true })).toBe(
      'French · Signs · Forcés · IA',
    );
  });
});

describe('the subtitle button', () => {
  it('says subtitles are off when none is picked', () => {
    expect(subtitleLabel(subs({}), t)).toBe('Désactivés');
  });

  it('names the picked track by its own label', () => {
    const tracks = [{ index: 2, language: 'fra', url: '', label: 'Forcés' }];

    expect(subtitleLabel(subs({ active: 2, tracks }), t)).toBe('Forcés');
  });

  it('falls back to the language when the track carries no label', () => {
    const tracks = [{ index: 2, language: 'fra', url: '' }];

    expect(subtitleLabel(subs({ active: 2, tracks }), t)).toBe('Français');
  });

  it('numbers a picked track the list no longer holds', () => {
    expect(subtitleLabel(subs({ active: 4, tracks: [] }), t)).toBe('#5');
  });
});

describe('a subtitle row', () => {
  it('tells two tracks of one language apart by the title the file gave them', () => {
    const plain = { index: 0, language: 'eng', url: '' };
    const forTheDeaf = { index: 1, language: 'eng', url: '', title: 'SDH' };

    expect(subtitleRowLabel(t, plain)).toBe('Anglais');
    expect(subtitleRowLabel(t, forTheDeaf)).toBe('Anglais · SDH');
  });

  it('names forced subtitles so a sparse track cannot look like the full dialogue', () => {
    expect(subtitleRowLabel(t, { index: 0, language: 'fra', url: '', forced: true })).toBe(
      'Français · Forcés',
    );
  });

  it('keeps unnamed variants selectable with stable original track numbers', () => {
    const options = subtitleOptions(t, [
      { index: 1, language: 'fra', url: 'one' },
      { index: 4, language: 'fra', url: 'two' },
    ]);
    expect(options.map((option) => option.label)).toEqual([
      'Français · Piste 2',
      'Français · Piste 5',
    ]);
  });

  it('says a generated track was generated', () => {
    const made = { index: 1000, language: 'fra', url: '', generated: true };

    expect(subtitleRowLabel(t, made)).toBe('Français · IA');
  });
});

describe('the note under a subtitle row', () => {
  it('stays absent for a track that is ready', () => {
    expect(subNote(t, subs({ active: 1 }), 1)).toBeUndefined();
  });

  it('marks a track whose cues could not be fetched', () => {
    expect(subNote(t, subs({ failed: new Set([1]) }), 1)).toBe('Indisponible');
  });

  it('marks only the row being prepared, not its neighbours', () => {
    const preparing = subs({ active: 1, loading: true });

    expect(subNote(t, preparing, 1)).toBe('Préparation');
    expect(subNote(t, preparing, 2)).toBeUndefined();
  });
});

describe('the quality suffix on the title line', () => {
  it('says nothing for a title with no video track', () => {
    expect(qualityBadge({ video: null } as MediaItem)).toBe('');
  });

  it('reads the height, the codec and HDR, separated from the title', () => {
    const movie = { video: { height: 2160, codec: 'hevc', hdr: true } } as MediaItem;

    expect(qualityBadge(movie)).toBe(' · 2160p HEVC HDR');
  });

  it('drops the parts the track does not know', () => {
    const movie = { video: { height: null, codec: 'h264', hdr: false } } as MediaItem;

    expect(qualityBadge(movie)).toBe(' · H264');
  });

  it('says nothing when the track knows nothing worth showing', () => {
    const movie = { video: { height: null, codec: '', hdr: false } } as MediaItem;

    expect(qualityBadge(movie)).toBe('');
  });
});
