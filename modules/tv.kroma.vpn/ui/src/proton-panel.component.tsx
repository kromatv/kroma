import { useT } from '@kromatv/module-sdk';
import {
  Badge,
  Box,
  Button,
  Callout,
  Dropzone,
  type DropzoneRootProps,
  Row,
  Text,
} from '@kromatv/ui/kit';
import { Linking } from 'react-native';
import { ConnectButton } from './connect-button.component';
import { MetaLine } from './meta-line.component';
import { type DroppedFile, useProtonFiles } from './use-proton-files.hook';

const PROTON_DOWNLOADS = 'https://account.protonvpn.com/downloads';
const MAX_CONFIG_BYTES = 16 * 1024;
const STEPS = ['vpn.protonStep1', 'vpn.protonStep2', 'vpn.protonStep3'] as const;

/** Proton offers no way for another app to make a config, so the page walks
 * the admin through Proton's own generator and takes the files it hands out:
 * one per country, kept so the card switches between them in one click. */
export function ProtonPanel({
  busy,
  onSave,
}: Readonly<{ busy: boolean; onSave: (configs: string[]) => void }>) {
  const t = useT();
  const { files, valid, refused, take, refuse } = useProtonFiles();
  return (
    <Box gap={16}>
      <Steps />
      <DropFiles onDrop={(picked) => void take(picked)} onReject={refuse} />
      {refused ? (
        <Callout.Root tone="danger">
          <Callout.Title>{t('vpn.invalidConfig')}</Callout.Title>
        </Callout.Root>
      ) : null}
      {valid ? <ReadFiles files={files} /> : null}
      <ConnectButton
        label={t('vpn.connect')}
        busy={busy}
        ready={valid}
        onPress={() => onSave(files.map((one) => one.text.trim()))}
      />
    </Box>
  );
}

function Steps() {
  const t = useT();
  return (
    <>
      <MetaLine text={t('vpn.protonIntro')} />
      <Box gap={8}>
        {STEPS.map((step, index) => (
          <Row key={step} gap={10} align="flex-start">
            <Badge tone="neutral">{String(index + 1)}</Badge>
            <Text variant="meta" shrink={1}>
              {t(step)}
            </Text>
          </Row>
        ))}
      </Box>
      <Row>
        <Button
          variant="glass"
          size="sm"
          icon="external-link"
          role="link"
          label={t('vpn.protonOpen')}
          onPress={() => void Linking.openURL(PROTON_DOWNLOADS)}
        />
      </Row>
    </>
  );
}

function DropFiles(props: Readonly<Pick<DropzoneRootProps, 'onDrop' | 'onReject'>>) {
  const t = useT();
  return (
    <Dropzone.Root
      label={t('vpn.protonDrop')}
      accept=".conf,text/plain"
      maxSize={MAX_CONFIG_BYTES}
      multiple
      {...props}
    >
      <Dropzone.Icon />
      <Dropzone.Title>{t('vpn.protonDrop')}</Dropzone.Title>
      <Dropzone.Description>{t('vpn.protonDropHint')}</Dropzone.Description>
    </Dropzone.Root>
  );
}

function ReadFiles({ files }: Readonly<{ files: readonly DroppedFile[] }>) {
  const t = useT();
  return (
    <Callout.Root tone="success">
      <Callout.Title>{t('vpn.protonFiles', { count: files.length })}</Callout.Title>
      {files.map(({ name, proton }) => (
        <Callout.Detail key={name}>
          {proton?.server ? t('vpn.protonDetected', { server: proton.server }) : name}
          {proton?.portForwarding ? ` · ${t('vpn.protonPortForwarding')}` : ''}
        </Callout.Detail>
      ))}
    </Callout.Root>
  );
}
