import { Box } from '#ui/components/atoms/box';
import { Button } from '#ui/components/atoms/button';
import { IconButton } from '#ui/components/atoms/icon-button';
import { Text } from '#ui/components/atoms/text';
import type { PlayerSubCapabilities } from '#ui/components/organisms/player/media-types';
import type { PlayerSub } from '#ui/components/organisms/player/types';
import { styles, useStyles } from '#ui/core';
import { gradient } from '#ui/lib/style/css';
import { useT } from '#ui/services/i18n';
import type { SubtitleGenRequest } from './gen';
import { TranscribeFields, TranslateFields } from './generation-fields.component';
import { type GenerationForm, useGenerationForm } from './generation-form.hook';
import { ModeTabs } from './mode-tabs.component';

interface GenerateWizardProps {
  caps: PlayerSubCapabilities | null;
  sources: PlayerSub[];
  onStart: (req: SubtitleGenRequest) => void;
  onClose: () => void;
}

/**
 * The on-device subtitle-generation form (§5), prop-driven so @kromatv/ui stays
 * client-agnostic. Mode tabs pick transcribe (Whisper) / translate (LLM); ▲▼ move
 * between cycle fields, ◀▶ change the focused field, OK on the last row emits a
 * {@link SubtitleGenRequest} and closes. Modes are gated by `caps`.
 */
export function GenerateWizard({ caps, sources, onStart, onClose }: Readonly<GenerateWizardProps>) {
  const form = useGenerationForm(caps, sources);

  const start = () => {
    const request = form.request();
    if (request) {
      onStart(request);
      onClose();
    }
  };

  return (
    <Box
      radius="xl"
      borderWidth={1}
      border="rgba(124, 92, 255, 0.34)"
      p={32}
      style={gradient('linear-gradient(180deg, rgba(124,92,255,0.1), rgba(124,92,255,0.02))')}
    >
      <WizardHead form={form} caps={caps} onClose={onClose} />
      <WizardFields form={form} sources={sources} />
      <WizardFoot disabled={form.mode === 'translate' && sources.length === 0} onStart={start} />
    </Box>
  );
}

interface WizardHeadProps {
  form: GenerationForm;
  caps: PlayerSubCapabilities | null;
  onClose: () => void;
}

function WizardHead({ form, caps, onClose }: Readonly<WizardHeadProps>) {
  const t = useT();

  return (
    <>
      <Box row align="center" between gap={16} mb={24}>
        <Text variant="subheadingTv">{t('player.subGenerate')}</Text>
        {/* Pointer-only close: controlled at `false` so it never becomes a
            platform focus target (see ../../lib/virtual-focus.ts); not in the
            field list. */}
        <IconButton
          variant="glass"
          diameter={36}
          icon="x"
          glyph={17}
          focused={false}
          onPress={onClose}
          label={t('player.subGenClose')}
        />
      </Box>
      <ModeTabs mode={form.mode} caps={caps} onPick={form.setMode} onTurn={form.turnMode} />
    </>
  );
}

interface WizardFieldsProps {
  form: GenerationForm;
  sources: PlayerSub[];
}

const WizardFields = ({ form, sources }: Readonly<WizardFieldsProps>) => (
  <Box gap={12}>
    {form.mode === 'transcribe' ? (
      <TranscribeFields lang={form.lang} quality={form.quality} />
    ) : (
      <TranslateFields source={form.source} sources={sources} />
    )}
  </Box>
);

interface WizardFootProps {
  disabled: boolean;
  onStart: () => void;
}

function WizardFoot({ disabled, onStart }: Readonly<WizardFootProps>) {
  const s = useStyles(definition);
  const t = useT();

  return (
    <>
      <Text style={s.backgroundHint} color="text/40">
        {t('player.subGenBackground')}
      </Text>
      <Button
        block
        variant="primary"
        size="tv"
        icon="sparkles"
        label={t('player.subGenStart')}
        disabled={disabled}
        onPress={onStart}
        style={s.startButton}
      />
    </>
  );
}

const definition = styles({
  startButton: { mt: 4 },
  backgroundHint: { mx: 2, mt: 12, mb: 4, text: 'captionTv' },
});
