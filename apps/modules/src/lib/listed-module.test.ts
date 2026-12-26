import { describe, expect, it } from 'vitest';
import { listed } from './listed-module.fixture';

function drawing(ink: string): string {
  const svg = `<svg><path fill="${ink}"/></svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

describe('listedModules', () => {
  it('paints a module with the colours of its icon, and hands the icon out as an address', () => {
    const module = listed('tv.kroma.vpn', { icon: drawing('#0B3866') });

    expect(module.ramp).toBe('linear-gradient(135deg, #0B3866 0%, #0B3866 100%)');
    expect(module.icon).toBe('/icon/tv.kroma.vpn/1.0.0.svg');
  });

  it('leaves the other languages out of what the page carries', () => {
    const module = listed('tv.kroma.vpn', { translations: { fr: { name: 'RPV' } } });

    expect(module).not.toHaveProperty('translations');
  });
});
