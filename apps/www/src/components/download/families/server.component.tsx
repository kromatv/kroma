import { site } from '@kromatv/site-meta';
import { AppFile, OtherFile } from '#site/components/download/app-file.component';
import { CodeBlock } from '#site/components/download/code-block.component';
import { useDownloadChannel, useDownloadRelease } from '#site/components/download/channel';
import { DeviceWords } from '#site/components/download/device-words.component';
import { Disclosure } from '#site/components/download/disclosure.component';
import { ProseLink } from '#site/components/download/links.component';
import { StepList } from '#site/components/download/step-list.component';
import { Rich } from '#site/components/rich.component';
import { cargoCommand, composeFile, dockerCommand } from '#site/lib/server-commands';
import { TARGETS, type TargetId } from '#site/lib/release-targets';
import { m } from '#site/paraglide/messages';

/** The image of the chosen channel: a version never changes, `latest` follows every change. */
function useImageTag() {
  const { channel } = useDownloadChannel();
  const release = useDownloadRelease();
  return channel === 'stable' && release ? release.version : 'latest';
}

export function Docker() {
  const tag = useImageTag();
  return (
    <DeviceWords
      title={m.download_title_for({ name: 'Docker' })}
      body={m.download_server_lead()}
      needs={m.download_docker_badge()}
      steps={[m.download_docker_step_1(), m.download_docker_step_2(), m.download_docker_step_3()]}
      guide="/docs/docker"
    >
      <CodeBlock code={dockerCommand(tag)} label={m.download_docker_terminal()} />
      <Disclosure label="docker-compose.yml">
        <CodeBlock label="docker-compose.yml" code={composeFile(tag)} language="yaml" />
        <p className="mt-4 text-sm leading-relaxed text-muted">
          <Rich>{m.download_server_docker_media_body()}</Rich>
        </p>
      </Disclosure>
    </DeviceWords>
  );
}

const chipLabel = (target: TargetId) => m.download_for_chip({ chip: TARGETS[target].arch ?? '' });

function AutomaticUpdates() {
  return (
    <Disclosure label={m.download_nas_auto_updates()}>
      <StepList
        steps={[
          m.download_family_nas_synology_step_1(),
          m.download_family_nas_synology_step_2(),
          m.download_family_nas_synology_step_3(),
        ]}
      />
      <div className="mt-4">
        <CodeBlock
          code={site.packagesUrl}
          label={m.download_family_nas_source_label()}
          language="text"
        />
      </div>
    </Disclosure>
  );
}

export function Synology() {
  return (
    <DeviceWords
      title={m.download_title_for({ name: m.download_synology_title() })}
      body={m.download_nas_synology_body()}
      needs={m.download_synology_which()}
      steps={[
        m.download_server_synology_step_1(),
        m.download_server_synology_step_2(),
        m.download_server_synology_step_3(),
      ]}
      guide="/docs/synology"
    >
      <AppFile target="synology" label={chipLabel('synology')} />
      <OtherFile target="synology-arm" label={chipLabel('synology-arm')} />
      <AutomaticUpdates />
      <p className="text-sm leading-relaxed text-muted">
        {m.download_nas_other_body()}{' '}
        <a href="#docker" className="font-semibold text-text underline underline-offset-4">
          {m.download_nas_other_link()}
        </a>
      </p>
    </DeviceWords>
  );
}

export function Source() {
  return (
    <DeviceWords title={m.download_server_cargo_title()} body={m.download_server_cargo_body()}>
      <CodeBlock label={m.download_docker_terminal()} code={cargoCommand()} />
      <p className="text-sm">
        <ProseLink href={`${site.repo}/blob/main/server/README.md`}>
          {m.download_server_cargo_link()}
        </ProseLink>
      </p>
    </DeviceWords>
  );
}
