import { useT } from '@kromatv/module-sdk';
import { Button, Dialog, Row, Stepper, useStepper } from '@kromatv/ui/kit';
import { FailureNote } from './failure-note.component';
import { numberIn } from './grab-target';
import { FilesPanel } from './manual-grab-files.component';
import { SourceStep } from './manual-grab-source.component';
import { TargetStep } from './manual-grab-target.component';
import { joinsSwarm } from './protocol';
import type { ReleaseSource } from './release-source';
import { useClientProtocols } from './use-client-protocols.hook';
import { useEpisodeNames } from './use-episode-names.hook';
import { useIndexerSearch } from './use-indexer-search.hook';
import { type ManualGrab, useManualGrab } from './use-manual-grab.hook';

const FLOW = { gap: 22 } as const;
const BAR = { paddingHorizontal: 4 } as const;

interface ManualGrabModalProps {
  onClose: () => void;
  onAdded: () => void;
}

/** Adds a release by hand: where it comes from, which title it is for, and
 *  which of its files to download. */
export function ManualGrabModal({ onClose, onAdded }: Readonly<ManualGrabModalProps>) {
  const t = useT();
  const protocols = useClientProtocols();
  const grab = useManualGrab(() => {
    onAdded();
    onClose();
  });
  const { source, target, error, busy } = grab;
  const search = useIndexerSearch(target);
  return (
    <Dialog.Root open title={t('manual.title')} onClose={onClose} width="lg">
      <Stepper.Root
        label={t('manual.title')}
        value={grab.step}
        onValueChange={grab.setStep}
        size="sm"
        style={FLOW}
      >
        <Steps source={source} />
        <Stepper.Panel value="source">
          <SourceStep search={search} protocols={protocols} onPicked={grab.take} />
        </Stepper.Panel>
        {source ? <ReleasePanels grab={grab} source={source} /> : null}
        <FailureNote text={error} />
        <Footer busy={busy} onCancel={onClose} onAdd={() => void grab.add()} />
      </Stepper.Root>
    </Dialog.Root>
  );
}

const hasFiles = (source: ReleaseSource | null) => source === null || joinsSwarm(source);

function Steps({ source }: Readonly<{ source: ReleaseSource | null }>) {
  const t = useT();
  const unpicked = source === null;
  return (
    <Stepper.List style={BAR}>
      <Stepper.Item value="source" icon="search">
        <Stepper.Label>{t('manual.step.source')}</Stepper.Label>
      </Stepper.Item>
      <Stepper.Item value="target" icon="movie" disabled={unpicked}>
        <Stepper.Label>{t('manual.step.target')}</Stepper.Label>
      </Stepper.Item>
      {hasFiles(source) ? (
        <Stepper.Item value="files" icon="file-text" disabled={unpicked}>
          <Stepper.Label>{t('manual.step.files')}</Stepper.Label>
        </Stepper.Item>
      ) : null}
    </Stepper.List>
  );
}

function ReleasePanels({ grab, source }: Readonly<{ grab: ManualGrab; source: ReleaseSource }>) {
  const { target, setTarget, reading, selection, read } = grab;
  const episodes = useEpisodeNames(target.tmdbId, numberIn(target.season));
  const retry = () => read(source);
  return (
    <>
      <Stepper.Panel value="target">
        <TargetStep
          releaseTitle={source.releaseTitle}
          target={target}
          onTargetChange={setTarget}
          reading={reading}
          onRetry={retry}
        />
      </Stepper.Panel>
      {hasFiles(source) ? (
        <Stepper.Panel value="files">
          <FilesPanel reading={reading} onRetry={retry} episodes={episodes} selection={selection} />
        </Stepper.Panel>
      ) : null}
    </>
  );
}

interface FooterProps {
  busy: boolean;
  onCancel: () => void;
  onAdd: () => void;
}

function Footer({ busy, onCancel, onAdd }: Readonly<FooterProps>) {
  const t = useT();
  const { first, last } = useStepper();
  const cancel = <Button variant="ghost" size="sm" label={t('common.cancel')} onPress={onCancel} />;
  if (first) {
    return (
      <Row justify="flex-end" gap={8} mt={6}>
        {cancel}
      </Row>
    );
  }
  return (
    <Row between gap={8} mt={6}>
      <Stepper.Previous label={t('manual.back')} />
      <Row gap={8}>
        {cancel}
        {last ? <AddButton busy={busy} onAdd={onAdd} /> : <Stepper.Next label={t('manual.next')} />}
      </Row>
    </Row>
  );
}

function AddButton({ busy, onAdd }: Readonly<Omit<FooterProps, 'onCancel'>>) {
  const t = useT();
  return (
    <Button
      variant="primary"
      size="sm"
      icon="download"
      label={busy ? t('manual.adding') : t('manual.add')}
      onPress={onAdd}
      loading={busy}
    />
  );
}
