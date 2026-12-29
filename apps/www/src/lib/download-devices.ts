/** Every device the download page has KROMA for, by what kind of thing it is. */
export const FAMILIES = {
  televisions: ['samsung', 'lg', 'android-tv', 'apple-tv', 'steam-deck'],
  mobile: ['iphone', 'android'],
  computers: ['macos', 'windows', 'linux', 'browser'],
  server: ['docker', 'synology', 'source'],
} as const;

export type FamilyId = keyof typeof FAMILIES;

export type DeviceId = (typeof FAMILIES)[FamilyId][number];

export const FAMILY_IDS = ['televisions', 'mobile', 'computers', 'server'] as const;

const DEVICES = FAMILY_IDS.flatMap((family) =>
  FAMILIES[family].map((id: DeviceId) => ({ id, family })),
);

/** The addresses of a page from before it had one for each device. */
const FORMER = new Map<string, DeviceId>([['serveur', 'docker']]);

export function familyOf(device: DeviceId): FamilyId {
  return DEVICES.find(({ id }) => id === device)?.family ?? 'televisions';
}

/** The device that the end of an address names: `#steam-deck`. */
export function deviceFromHash(hash: string): DeviceId | null {
  const name = hash.replace(/^#/, '');
  return FORMER.get(name) ?? DEVICES.find(({ id }) => id === name)?.id ?? null;
}
