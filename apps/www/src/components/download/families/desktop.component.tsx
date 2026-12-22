import { useDownloadRelease } from '#site/components/download/channel';
import { DownloadButton } from '#site/components/download/download-button.component';
import { PlatformEntry } from '#site/components/download/platform-entry.component';
import { L } from '#site/components/localized-link';
import { fromDownload } from '#site/lib/build-file';
import { megabytes } from '#site/lib/releases';
import { TARGETS, type TargetId } from '#site/lib/release-targets';
import { m } from '#site/paraglide/messages';

const leftToRight = (text: string) => `\u2066${text}\u2069`;

export function DesktopFamily({
  platform = 'macos',
}: Readonly<{ platform?: 'macos' | 'windows' | 'linux' }>) {
  const release = useDownloadRelease();
  const computers = {
    macos: {
      name: 'macOS',
      targets: ['macos'],
      help: m.download_mac_help(),
    },
    windows: {
      name: 'Windows',
      targets: ['windows-exe', 'windows-msi'],
      help: m.download_windows_help(),
    },
    linux: {
      name: 'Linux',
      targets: ['linux-appimage', 'linux-deb'],
      help: m.download_linux_help(),
    },
  } as const;
  const computer = computers[platform];
  return (
    <PlatformEntry
      id="desktop"
      heading="h2"
      name={computer.name}
      description={m.download_desktop_installer()}
      help={
        <div>
          <p className="text-sm leading-relaxed text-muted">{computer.help}</p>
          <L
            to="/docs/desktop"
            className="mt-3 inline-block text-sm font-semibold underline underline-offset-4"
          >
            {m.download_ui_detailed_steps()}
          </L>
        </div>
      }
    >
      {computer.targets.map((target: TargetId) => {
        const download = release?.downloads.find((file) => file.target === target);
        const { arch, ext } = TARGETS[target];
        const label = target === 'macos' && arch ? arch : ext;
        return download ? (
          <DownloadButton
            key={target}
            file={{
              ...fromDownload(download),
              meta: `${TARGETS[target].ext} · ${megabytes(download.bytes)}`,
            }}
            label={
              platform === 'macos'
                ? m.download_for_chip({ chip: label })
                : `${m.download_ui_download()} ${leftToRight(label)}`
            }
            prominent={target === computer.targets[0]}
            showChecksum={false}
          />
        ) : (
          <p
            key={target}
            className="rounded-xl border border-dashed border-border p-3 text-sm text-dim"
          >
            {m.download_unavailable({ platform: label })}
          </p>
        );
      })}
      {platform === 'macos' && (
        <p className="text-sm leading-relaxed text-muted">{m.download_mac_which()}</p>
      )}
    </PlatformEntry>
  );
}
