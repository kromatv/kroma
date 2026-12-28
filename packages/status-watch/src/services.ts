import type { z } from 'zod';
import { AllReady, AppClaims, Catalog, Healthy, Release, Sources } from './answers';

/** Where a watcher stands: on Cloudflare's network, or on a server of its own. */
export type Watcher = 'edge' | 'host';

export type Probe =
  | { kind: 'page'; url: string }
  | { kind: 'json'; url: string; expect: z.ZodType }
  | { kind: 'relay'; host: string };

export interface Service {
  id: ServiceId;
  plan: 'free' | 'plus';
  /** The watcher that does not stand on the same ground, so that it still sees when all of it goes. */
  outside: Watcher;
  probe: Probe;
}

export type ServiceId =
  | 'site'
  | 'downloads'
  | 'modules'
  | 'push'
  | 'mail'
  | 'links'
  | 'packages'
  | 'tv'
  | 'licences'
  | 'relay';

/** What KROMA's users and KROMA+ customers depend on, in the order the page shows it. */
export const SERVICES: readonly Service[] = [
  {
    id: 'site',
    plan: 'free',
    outside: 'host',
    probe: { kind: 'page', url: 'https://kroma.tv/' },
  },
  {
    id: 'downloads',
    plan: 'free',
    outside: 'edge',
    probe: {
      kind: 'json',
      url: 'https://github.com/kromatv/kroma/releases/download/desktop-stable/latest.json',
      expect: Release,
    },
  },
  {
    id: 'modules',
    plan: 'free',
    outside: 'host',
    probe: { kind: 'json', url: 'https://modules.kroma.tv/modules.json', expect: Catalog },
  },
  {
    id: 'push',
    plan: 'free',
    outside: 'host',
    probe: { kind: 'json', url: 'https://push.kroma.tv/health', expect: AllReady },
  },
  {
    id: 'mail',
    plan: 'free',
    outside: 'host',
    probe: { kind: 'json', url: 'https://mail.kroma.tv/health', expect: AllReady },
  },
  {
    id: 'links',
    plan: 'free',
    outside: 'host',
    probe: {
      kind: 'json',
      url: 'https://open.kroma.tv/.well-known/apple-app-site-association',
      expect: AppClaims,
    },
  },
  {
    id: 'packages',
    plan: 'free',
    outside: 'host',
    probe: { kind: 'json', url: 'https://packages.kroma.tv/', expect: Sources },
  },
  {
    id: 'tv',
    plan: 'free',
    outside: 'host',
    probe: { kind: 'page', url: 'https://demo.kroma.tv/' },
  },
  {
    id: 'licences',
    plan: 'plus',
    outside: 'host',
    probe: { kind: 'json', url: 'https://plus.kroma.tv/health', expect: Healthy },
  },
  {
    id: 'relay',
    plan: 'plus',
    outside: 'edge',
    probe: { kind: 'relay', host: 'relay.kroma.direct' },
  },
];
