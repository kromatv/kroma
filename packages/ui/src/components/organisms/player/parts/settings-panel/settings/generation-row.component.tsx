import { subtitleEtaTime, subtitleStageKey } from '@kromatv/core';
import { Box } from '#ui/components/atoms/box';
import { Progress } from '#ui/components/atoms/progress';
import { Text } from '#ui/components/atoms/text';
import type { PlayerSubtitleGeneration } from '#ui/components/organisms/player/media-types';
import { styles } from '#ui/core';
import { useT } from '#ui/services/i18n';
import { AiBadge } from './ai-badge.component';
import { usePanelText } from './panel-text.hook';
import { TrashButton } from './trash-button.component';

const RUNNING_INK = '#9A8FF0';

interface GenerationProps {
  generation: PlayerSubtitleGeneration;
}

/** A generation the server is running, or one that failed. */
export function GenerationRow({
  generation,
  onCancel,
}: Readonly<GenerationProps & { onCancel: (id: string) => void }>) {
  const text = usePanelText();

  return (
    <Box radius="xl" borderWidth={1} border="rgba(124, 92, 255, 0.4)" bg="ai/6" p={16}>
      <Box row align="center" gap={14}>
        <Text style={[text.label, s.lang]}>{generation.lang ?? ''}</Text>
        <AiBadge />
        <TrashButton label="player.subGenCancel" onPress={() => onCancel(generation.id)} />
      </Box>
      {generation.status === 'error' ? (
        <Failure generation={generation} />
      ) : (
        <Advance generation={generation} />
      )}
    </Box>
  );
}

function Failure({ generation: { error, stage } }: Readonly<GenerationProps>) {
  const text = usePanelText();
  const t = useT();

  return (
    <Box row align="center" mt={8}>
      <Box row align="center">
        <Text style={text.note} color="danger">
          {error ?? t(subtitleStageKey(stage))}
        </Text>
      </Box>
    </Box>
  );
}

function Stage({ running, progress }: Readonly<{ running: string; progress: number }>) {
  const text = usePanelText();

  return (
    <Box row align="center" between mt={8}>
      <Box row align="center" gap={8}>
        <Box w={6} h={6} radius="circle" bg="aiIndicator" />
        <Text style={text.note} color={RUNNING_INK}>
          {running}
        </Text>
      </Box>
      <Text tabular style={text.note} color="aiText">
        {`${Math.round(progress * 100)} %`}
      </Text>
    </Box>
  );
}

function Advance({ generation: { mode, stage, progress, etaSec } }: Readonly<GenerationProps>) {
  const text = usePanelText();
  const t = useT();
  const engine = mode === 'translate' ? t('player.subAiBadge') : 'Whisper';
  const running = `${engine} · ${t(subtitleStageKey(stage))}`;

  return (
    <>
      <Stage running={running} progress={progress} />
      <Box mt={6}>
        <Progress
          label={running}
          value={progress}
          color="aiProgress"
          trackColor="white/10"
          rounded
        />
      </Box>
      {etaSec === null ? null : (
        <Text style={[text.note, s.eta]} color="white/40">
          {t('player.subEta', { time: subtitleEtaTime(etaSec) })}
        </Text>
      )}
    </>
  );
}

const s = styles({
  lang: { flex: 1 },
  eta: { mt: 6 },
});
