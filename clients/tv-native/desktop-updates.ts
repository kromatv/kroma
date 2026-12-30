const RELEASES = 'https://github.com/kromatv/kroma/releases/download';

const PUBLIC_KEY = 'RWTtzma1p+IbNlMiHH3hp6hrYvkOq1dPDvf2+btU5TFZxaT3D3sMGknE';

const FEEDS = {
  stable: {
    linux: `${RELEASES}/desktop-stable/linux.json`,
    windows: `${RELEASES}/desktop-stable/latest.json`,
    macos: `${RELEASES}/desktop-stable/latest.json`,
  },
  canary: {
    linux: `${RELEASES}/steamdeck-latest/latest.json`,
    windows: `${RELEASES}/windows-latest/latest.json`,
    macos: `${RELEASES}/macos-latest/latest.json`,
  },
} as const;

type Channel = keyof typeof FEEDS;

const isChannel = (name: string): name is Channel => Object.hasOwn(FEEDS, name);

/**
 * Where an app installed on a computer takes its updates from, by system: the
 * channel it is built for, for as long as it is installed. A build that names
 * no channel never updates itself.
 */
export function desktopUpdates(channel: string | undefined) {
  if (!channel) {
    return {};
  }
  if (!isChannel(channel)) {
    throw new Error(
      `KROMA_DESKTOP_FEED is ${channel}, not one of ${Object.keys(FEEDS).join(', ')}`,
    );
  }
  const { linux, windows, macos } = FEEDS[channel];
  return {
    linux: { updates: linux },
    windows: { updates: { feed: windows, publicKey: PUBLIC_KEY } },
    macos: { updates: { feed: macos, publicKey: PUBLIC_KEY } },
  };
}
