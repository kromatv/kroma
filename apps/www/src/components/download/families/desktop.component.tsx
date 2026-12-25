import { PlatformDownload } from '#site/components/download/platform-download.component';
import { PlatformEntry } from '#site/components/download/platform-entry.component';
import { L } from '#site/components/localized-link';
import { TARGETS, type TargetId } from '#site/lib/release-targets';
import { m } from '#site/paraglide/messages';

const leftToRight = (text: string) => `\u2066${text}\u2069`;

export function DesktopFamily({
  platform = 'macos',
}: Readonly<{ platform?: 'macos' | 'windows' | 'linux' }>) {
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
      {computer.targets.map((target: TargetId, at) => (
        <PlatformDownload
          key={target}
          target={target}
          label={
            platform === 'macos'
              ? m.download_for_chip({ chip: TARGETS[target].arch ?? '' })
              : `${m.download_ui_download()} ${leftToRight(TARGETS[target].ext)}`
          }
          secondary={at > 0}
        />
      ))}
      {platform === 'macos' && (
        <p className="text-sm leading-relaxed text-muted">{m.download_mac_which()}</p>
      )}
    </PlatformEntry>
  );
}
