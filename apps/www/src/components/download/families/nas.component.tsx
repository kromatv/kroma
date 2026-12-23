import { site } from '@kromatv/site-meta';
import { IconBrandDocker, IconServer, IconWorld } from '@tabler/icons-react';
import { useState } from 'react';
import { useDownloadRelease } from '#site/components/download/channel';
import { CodeBlock } from '#site/components/download/code-block.component';
import { DevicePicker } from '#site/components/download/device-picker.component';
import { DockerPanel } from '#site/components/download/families/docker.component';
import { family } from '#site/components/download/families/meta';
import { PlatformDownload } from '#site/components/download/platform-download.component';
import { PlatformEntry } from '#site/components/download/platform-entry.component';
import { PlatformFamily } from '#site/components/download/platform-family.component';
import { ServerAddressForm } from '#site/components/download/server-address-form.component';
import { StepList } from '#site/components/download/step-list.component';
import { TARGETS, type TargetId } from '#site/lib/release-targets';
import { downloadsFor } from '#site/lib/releases';
import { m } from '#site/paraglide/messages';

export function NasFamily() {
  const [selected, setSelected] = useState('docker');
  const synologyBadge = useSynologyBadge();
  const choices = [
    { id: 'docker', name: 'Docker', icon: IconBrandDocker },
    { id: 'synology', name: 'Synology NAS', icon: IconServer },
    { id: 'browser', name: m.download_family_nas_web_name(), icon: IconWorld },
  ];
  return (
    <PlatformFamily
      meta={family('nas')}
      picker={
        <DevicePicker
          choices={choices}
          selected={selected}
          onSelect={setSelected}
          label={m.download_nas_choice_label()}
          controls="nas-download"
        />
      }
    >
      {selected === 'docker' && <DockerPanel />}
      {selected === 'synology' && (
        <PlatformEntry
          name={m.download_synology_title()}
          badge={synologyBadge}
          description={m.download_nas_synology_body()}
          help={
            <div className="space-y-5">
              <StepList
                steps={[
                  m.download_server_synology_step_1(),
                  m.download_server_synology_step_2(),
                  m.download_server_synology_step_3(),
                ]}
              />
              <details>
                <summary className="cursor-pointer text-sm font-semibold underline underline-offset-4">
                  {m.download_nas_auto_updates()}
                </summary>
                <div className="mt-4 space-y-4">
                  <StepList
                    steps={[
                      m.download_family_nas_synology_step_1(),
                      m.download_family_nas_synology_step_2(),
                      m.download_family_nas_synology_step_3(),
                    ]}
                  />
                  <CodeBlock
                    code={site.packagesUrl}
                    label={m.download_family_nas_source_label()}
                    language="text"
                  />
                </div>
              </details>
            </div>
          }
        >
          <SynologyDownloads />
        </PlatformEntry>
      )}
      {selected === 'browser' && (
        <PlatformEntry
          name={m.download_in_browser()}
          badge={m.download_family_nas_web_tag()}
          description={m.download_nas_browser_body()}
        >
          <ServerAddressForm />
        </PlatformEntry>
      )}
      {selected !== 'docker' && (
        <p className="px-6 pb-8 text-sm leading-relaxed text-muted sm:px-10">
          {m.download_nas_other_body()}{' '}
          <button
            type="button"
            onClick={() => setSelected('docker')}
            className="font-semibold text-text underline underline-offset-4"
          >
            {m.download_nas_other_link()}
          </button>
        </p>
      )}
    </PlatformFamily>
  );
}

function useSynologyArm() {
  return downloadsFor(useDownloadRelease(), ['synology-arm']).length > 0;
}

function useSynologyBadge() {
  return useSynologyArm() ? 'DSM 7 · x86-64 & ARM64' : 'DSM 7 · x86-64';
}

const chip = (target: TargetId) => m.download_for_chip({ chip: TARGETS[target].arch ?? '' });

function SynologyDownloads() {
  const arm = useSynologyArm();
  if (!arm) {
    return <PlatformDownload target="synology" label={m.download_synology_package()} />;
  }
  return (
    <>
      <PlatformDownload target="synology" label={chip('synology')} />
      <PlatformDownload target="synology-arm" label={chip('synology-arm')} secondary />
      <p className="text-sm leading-relaxed text-muted">{m.download_synology_which()}</p>
    </>
  );
}
