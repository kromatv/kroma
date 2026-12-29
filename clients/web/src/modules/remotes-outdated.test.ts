import { ModuleInfo } from '@kromatv/client/modules';
import { ModuleRegistry } from '@kromatv/module-sdk';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RemoteLoaders } from './remote-loaders';
import { createRuntimeRemotes } from './remotes';

const served = (id: string, revision: string, more: Partial<ModuleInfo> = {}) =>
  ModuleInfo.parse({ id, name: id, enabled: true, frontend: { revision }, ...more });

const VPN = served('vpn', 'a1a1a1a1');
const NOTES = served('notes', 'b1b1b1b1');

const loaders: RemoteLoaders = {
  provideShared: async () => ({}),
  provideEntryShared: async () => ({}),
  readDeclaration: async () => null,
  importRemote: async (entry) => ({
    default: { id: /modules\/(\w+)/.exec(entry)?.[1] ?? '', version: '1.0.0' },
  }),
};

beforeEach(() => {
  vi.stubGlobal('window', { location: { origin: 'http://localhost:3000' } });
});

describe('what a host holds, beside what the server lists', () => {
  it.each([
    { when: 'the same modules', listed: [VPN, NOTES], held: ['vpn', 'notes'], isKept: true },
    {
      when: 'a module of another revision',
      listed: [served('vpn', 'a2a2a2a2'), NOTES],
      held: ['notes', 'vpn'],
      isKept: false,
    },
    { when: 'one module less', listed: [NOTES], held: ['notes'], isKept: false },
    {
      when: 'one module more',
      listed: [VPN, NOTES, served('lights', 'c1c1c1c1')],
      held: ['vpn', 'notes', 'lights'],
      isKept: false,
    },
    {
      when: 'a module now switched off',
      listed: [served('vpn', 'a1a1a1a1', { enabled: false }), NOTES],
      held: ['vpn', 'notes'],
      isKept: true,
    },
  ])('follows $when', async ({ listed, held, isKept }) => {
    const list = vi.fn(async () => [VPN, NOTES]);
    const remotes = createRuntimeRemotes(list);
    const registry = new ModuleRegistry();
    await remotes.loadRuntimeRemotes(registry, loaders);
    const before = remotes.isUpToDate(listed);

    list.mockResolvedValue(listed);
    await remotes.loadRuntimeRemotes(registry);

    expect(before).toBe(isKept);
    expect(registry.ids()).toEqual(held);
    expect(remotes.isUpToDate(listed)).toBe(true);
  });
});
