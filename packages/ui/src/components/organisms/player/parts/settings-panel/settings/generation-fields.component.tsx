import type { GEN_LANGS, GenQuality } from '@kromatv/client/subtitles';
import { langKey } from '@kromatv/core';
import type { MessageKey, Translate } from '@kromatv/i18n';
import { Text } from '#ui/components/atoms/text';
import type { PlayerSub } from '#ui/components/organisms/player/types';
import { useStyles } from '#ui/core';
import { useT } from '#ui/services/i18n';
import { CycleField } from './cycle-field.component';
import type { Cycle } from './generation-form.hook';
import { panel } from './panel-style';

type SpokenLang = (typeof GEN_LANGS)[number];

const QUALITY_LABEL: Record<GenQuality, MessageKey> = {
  fast: 'player.subQualityFast',
  balanced: 'player.subQualityBalanced',
  accurate: 'player.subQualityAccurate',
};

// The language named in the reader's own language. `label` is not for
// reading: it is the track name the server resolves back to a language.
function spoken(t: Translate, lang: SpokenLang): string {
  const key = langKey(lang.code);
  return key ? t(key) : lang.label;
}

function sourceLabel(t: Translate, { label, language, index }: PlayerSub): string {
  return label || language?.toUpperCase() || t('player.subtitleTrack', { number: index + 1 });
}

export function TranscribeFields({
  lang,
  quality,
}: Readonly<{ lang: Cycle<SpokenLang>; quality: Cycle<GenQuality> }>) {
  const t = useT();

  return (
    <>
      <CycleField
        label={t('player.subSpokenLang')}
        value={lang.value ? spoken(t, lang.value) : ''}
        onStep={lang.step}
      />
      <CycleField
        label={t('player.subQuality')}
        value={quality.value ? t(QUALITY_LABEL[quality.value]) : ''}
        onStep={quality.step}
      />
    </>
  );
}

export function TranslateFields({
  source,
  sources,
}: Readonly<{ source: Cycle<PlayerSub>; sources: readonly PlayerSub[] }>) {
  const s = useStyles(panel);
  const t = useT();
  const shown = source.value ?? sources[0];

  if (!shown) {
    return <Text style={s.panelEmpty}>{t('player.subNoSource')}</Text>;
  }
  return (
    <CycleField label={t('player.subSource')} value={sourceLabel(t, shown)} onStep={source.step} />
  );
}
