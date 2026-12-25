import { describe, expect, it } from 'vitest';
import { joinsSwarm, protocolLabel, protocolsOf } from './protocol';

const catalog: Record<string, string> = { 'protocol.usenet': 'Usenet' };
const t = (key: string) => catalog[key] ?? key;

describe('protocolLabel', () => {
  it('names a protocol by its catalog label', () => {
    expect(protocolLabel(t, 'usenet')).toBe('Usenet');
  });

  it('names a protocol the catalog does not know by its own name', () => {
    expect(protocolLabel(t, 'ed2k')).toBe('ed2k');
  });
});

describe('joinsSwarm', () => {
  it('is true of a torrent only', () => {
    expect(joinsSwarm({ protocol: 'torrent' })).toBe(true);
    expect(joinsSwarm({ protocol: 'usenet' })).toBe(false);
  });
});

describe('protocolsOf', () => {
  it('lists what the enabled clients take, a torrent first, then by name', () => {
    const clients = [
      { enabled: true, protocols: ['usenet', 'ed2k'] },
      { enabled: true, protocols: ['torrent', 'usenet'] },
      { enabled: false, protocols: ['soulseek'] },
    ];

    expect(protocolsOf(clients)).toEqual(['torrent', 'ed2k', 'usenet']);
  });

  it('offers a torrent when no client has said what it takes', () => {
    expect(protocolsOf([])).toEqual(['torrent']);
  });
});
