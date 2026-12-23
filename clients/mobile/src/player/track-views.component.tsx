import type { MediaItem } from '@kromatv/client/media';
import { LANG_OFF } from '@kromatv/core';
import { AUDIO_FILTER_KEY, type SubtitleAppearance } from '@kromatv/ui';
import { Box } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { useT } from '#mobile/lib/i18n';
import type { LangPrefs } from '#mobile/lib/lang-prefs.hook';
import type { Engine } from './engine';
import { SheetMenu, type SheetView } from './sheet-menu.component';
import { SubAppearanceView, sizeName } from './sub-appearance-view.component';
import {
  type AudioOption,
  audioOptions,
  qualityBadge,
  subNote,
  subtitleLabel,
  subtitleOptions,
} from './track-options';
import { Row, SubHeader } from './track-sheet-rows.component';
import type { SubView } from './subtitle-tracks';
import type { Subtitles } from './use-subtitles.hook';

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const FILTERS = ['off', 'standard', 'night'] as const;

type Translate = ReturnType<typeof useT>;

/** What the views of the sheet read and change. */
export interface SheetSubject {
  engine: Pick<
    Engine,
    | 'offline'
    | 'localAudio'
    | 'audioIndex'
    | 'filter'
    | 'rate'
    | 'setAudio'
    | 'setFilter'
    | 'setRate'
  >;
  subs: Subtitles;
  item: MediaItem;
  appearance: SubtitleAppearance;
  onAppearance(next: Partial<SubtitleAppearance>): void;
  statsOn: boolean;
  onToggleStats(): void;
  /** Picking a track dismisses the whole sheet rather than returning to the
   * menu; the back chevron is what browses the other settings. */
  onClose(): void;
}

export type ViewProps = Readonly<
  SheetSubject & {
    prefs: Pick<LangPrefs, 'setAudio' | 'setSubtitle'>;
    show(view: SheetView): void;
    onBack(): void;
  }
>;

function Choice<Value>({
  value,
  onPick,
  ...row
}: Readonly<
  Omit<ComponentProps<typeof Row>, 'onPress'> & { value: Value; onPick(value: Value): void }
>) {
  return <Row {...row} onPress={() => onPick(value)} />;
}

// Direct play has no ladder to climb: the one "quality" is the file itself,
// which is exactly what the TV's row says too.
function qualityLabel(t: Translate, item: MediaItem): string {
  return `${t('player.qualityAuto')}${qualityBadge(item)}`;
}

function speedLabel(t: Translate, rate: number): string {
  return rate === 1 ? t('player.normalSpeed') : `${rate}x`;
}

export function MenuView({ engine, subs, item, onClose, ...at }: ViewProps) {
  const t = useT();
  const router = useRouter();
  const audio = audioOptions(engine, item, t);
  const report = () => {
    onClose();
    router.push(`/report/${item.id}?kind=${item.kind === 'episode' ? 'episode' : 'movie'}`);
  };
  return (
    <SheetMenu
      t={t}
      quality={qualityLabel(t, item)}
      audioCount={audio.length}
      audio={audio.find(({ index }) => index === engine.audioIndex)?.label}
      filter={engine.offline ? null : t(AUDIO_FILTER_KEY[engine.filter])}
      subtitles={subtitleLabel(subs, t)}
      appearance={sizeName[at.appearance.size]}
      speed={speedLabel(t, engine.rate)}
      statsOn={at.statsOn}
      onToggleStats={at.onToggleStats}
      go={at.show}
      onReport={report}
    />
  );
}

export function QualityView({ item, onBack, onClose }: ViewProps) {
  const t = useT();
  return (
    <Box>
      <SubHeader title={t('player.quality')} onBack={onBack} />
      <Row label={qualityLabel(t, item)} selected onPress={() => onClose()} />
    </Box>
  );
}

export function AudioView({ engine, item, prefs, onBack, onClose }: ViewProps) {
  const t = useT();
  // Picking a language REMEMBERS it (account-level, like the TV): the next
  // title opens on this language when it can.
  const pick = (track: AudioOption) => {
    engine.setAudio(track.index);
    if (track.prefCode) {
      prefs.setAudio(track.prefCode);
    }
    onClose();
  };
  return (
    <Box>
      <SubHeader title={t('player.audioTracks')} onBack={onBack} />
      {audioOptions(engine, item, t).map((track) => (
        <Choice
          key={track.index}
          label={track.label}
          selected={engine.audioIndex === track.index}
          value={track}
          onPick={pick}
        />
      ))}
    </Box>
  );
}

export function FilterView({ engine, onBack, onClose }: ViewProps) {
  const t = useT();
  const pick = (filter: Engine['filter']) => {
    engine.setFilter(filter);
    onClose();
  };
  return (
    <Box>
      <SubHeader title={t('player.audioFilters')} onBack={onBack} />
      {FILTERS.map((filter) => (
        <Choice
          key={filter}
          label={t(AUDIO_FILTER_KEY[filter])}
          selected={engine.filter === filter}
          value={filter}
          onPick={pick}
        />
      ))}
    </Box>
  );
}

// "Off" is itself a remembered preference: the next title starts with
// subtitles off instead of re-enabling the old language.
function pickSubtitle({ subs, prefs, onClose }: ViewProps, track: SubView | null): void {
  const language = track ? track.language : LANG_OFF;
  subs.pick(track ? track.index : null);
  if (language) {
    prefs.setSubtitle(language);
  }
  onClose();
}

export function SubtitleView(props: ViewProps) {
  const { subs, onBack } = props;
  const t = useT();
  const pick = (track: SubView | null) => pickSubtitle(props, track);
  return (
    <Box>
      <SubHeader title={t('player.subtitles')} onBack={onBack} />
      <Choice
        label={t('player.subtitlesOff')}
        selected={subs.active === null}
        value={null}
        onPick={pick}
      />
      {subtitleOptions(t, subs.tracks).map((track) => (
        <Choice
          key={track.index}
          label={track.label}
          selected={subs.active === track.index}
          disabled={subs.failed.has(track.index)}
          note={subNote(t, subs, track.index)}
          value={track}
          onPick={pick}
        />
      ))}
    </Box>
  );
}

export function AppearanceView({ appearance, onAppearance, onBack }: ViewProps) {
  const t = useT();
  return (
    <SubAppearanceView t={t} appearance={appearance} onAppearance={onAppearance} onBack={onBack} />
  );
}

export function SpeedView({ engine, onBack, onClose }: ViewProps) {
  const t = useT();
  const pick = (rate: number) => {
    engine.setRate(rate);
    onClose();
  };
  return (
    <Box>
      <SubHeader title={t('player.speed')} onBack={onBack} />
      {SPEEDS.map((rate) => (
        <Choice
          key={rate}
          label={speedLabel(t, rate)}
          selected={engine.rate === rate}
          value={rate}
          onPick={pick}
        />
      ))}
    </Box>
  );
}
