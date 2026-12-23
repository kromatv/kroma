type Named = readonly [pattern: RegExp, name: string];

// The order decides: Edge also says Chrome, and Chrome also says Safari.
const PLAYERS: readonly Named[] = [
  [/Edg\//, 'Edge'],
  [/Firefox\//, 'Firefox'],
  [/Chrome\//, 'Chrome'],
  [/Safari\//, 'Safari'],
];

const DEVICES: readonly Named[] = [
  [/iPhone|iPad/, 'iOS'],
  [/Android/, 'Android'],
  [/Mac OS X/, 'macOS'],
  [/Windows/, 'Windows'],
  [/Linux/, 'Linux'],
];

function nameIn(names: readonly Named[], userAgent: string): string | undefined {
  return names.find(([pattern]) => pattern.test(userAgent))?.[1];
}

export interface BrowserName {
  player: string;
  device: string;
}

/** What the dashboard calls the browser and the machine a user agent names. */
export function browserName(userAgent: string): BrowserName {
  return {
    player: nameIn(PLAYERS, userAgent) ?? 'Navigateur',
    device: nameIn(DEVICES, userAgent) ?? 'Web',
  };
}
