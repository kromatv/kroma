import { useDownloadChannel, useOffer } from '#site/components/download/channel';
import type { DownloadChannel } from '#site/lib/download-channel';
import type { TargetId } from '#site/lib/release-targets';

const COMMANDS: Readonly<Record<DownloadChannel, string>> = {
  stable: 'npx @kromatv/installer',
  canary: 'npx @kromatv/installer --source canary',
};

/** The channel a television's app comes from, and the command that installs it from there. */
export function useInstaller(target: TargetId) {
  const { channel: chosen } = useDownloadChannel();
  const offer = useOffer(target);
  const channel = offer ? offer.channel : chosen;
  return { channel, command: COMMANDS[channel] };
}
