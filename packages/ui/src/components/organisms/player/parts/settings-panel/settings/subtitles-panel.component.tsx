import { type Ref, useImperativeHandle, useState } from 'react';
import { Box } from '#ui/components/atoms/box';
import type { PanelHandle } from '#ui/components/organisms/player/lib/nav';
import { IconAi } from '#ui/components/organisms/player/parts/icons.component';
import type { PlayerSub } from '#ui/components/organisms/player/types';
import { useStyles } from '#ui/core';
import { FocusColumn } from '#ui/lib/focus/focus-scope.component';
import { useT } from '#ui/services/i18n';
import type { SubtitleGenBundle } from './gen';
import { GenerateWizard } from './generate-wizard.component';
import { GenerationRow } from './generation-row.component';
import { panel } from './panel-style';
import type { Picking } from './pick-list.component';
import { SelectRow } from './select-row.component';
import { SubtitleRow } from './subtitle-row.component';

interface SubtitlesPanelProps extends Picking<number | null> {
  subs: PlayerSub[];
  gen: SubtitleGenBundle;
  ref?: Ref<PanelHandle>;
}

/**
 * Subtitle picker (§5): an "Off" row, the embedded / downloaded tracks (AI tracks
 * carry a violet "IA" badge + a delete control), the live generation rows, and a
 * "create missing" row (leading sparkle) that opens the {@link GenerateWizard}
 * inline. Selecting a track returns to the menu; Back puts the wizard away first.
 */
export function SubtitlesPanel({ subs, gen, ref, ...picking }: Readonly<SubtitlesPanelProps>) {
  const s = useStyles(panel);
  const t = useT();
  const wizard = useWizard(ref);

  return (
    <Box>
      <FocusColumn style={s.panelList}>
        <TrackRows subs={subs} gen={gen} {...picking} />
        <GenerationRows gen={gen} />
        {gen.canCreate && !wizard.open ? (
          <SelectRow
            leading={<IconAi size={22} />}
            label={t('player.subCreateMissing')}
            onActivate={wizard.show}
          />
        ) : null}
      </FocusColumn>
      {gen.canCreate && wizard.open ? (
        <Box mt={12}>
          <GenerateWizard
            caps={gen.caps}
            sources={subs.filter((track) => track.url)}
            onStart={gen.onStart}
            onClose={wizard.hide}
          />
        </Box>
      ) : null}
    </Box>
  );
}

function useWizard(ref?: Ref<PanelHandle>) {
  const [open, setOpen] = useState(false);

  useImperativeHandle(
    ref,
    () => ({
      onKey: (key) => {
        if (!open || key !== 'Back') {
          return false;
        }
        setOpen(false);
        return true;
      },
    }),
    [open],
  );

  return { open, show: () => setOpen(true), hide: () => setOpen(false) };
}

type TrackRowsProps = Omit<SubtitlesPanelProps, 'ref'>;

function TrackRows({ subs, gen, current, onSelect, onBack }: Readonly<TrackRowsProps>) {
  const t = useT();
  const pick = (index: number | null) => {
    onSelect(index);
    onBack();
  };

  return (
    <>
      <SelectRow
        label={t('player.subtitlesOff')}
        selected={current === null}
        onActivate={() => pick(null)}
      />
      {subs.map((track) => (
        <SubtitleRow
          key={track.index}
          track={track}
          selected={current === track.index}
          onPick={pick}
          onDelete={gen.canDelete ? gen.onDelete : undefined}
        />
      ))}
    </>
  );
}

const GenerationRows = ({ gen }: Readonly<Pick<SubtitlesPanelProps, 'gen'>>) =>
  gen.pending.map((generation) => (
    <GenerationRow key={generation.id} generation={generation} onCancel={gen.onCancel} />
  ));
