import { SHARED_GLOBAL } from '@kromatv/module-sdk';
import { describe, expect, it } from 'vitest';
import { evaluateNative } from './evaluate-native';
import { EMPTY_NATIVE, notesNative, THROWING_NATIVE } from './native-bundle.fixture';
import { ROUTER_STAND_IN } from './router-stand-in';
import { nativeSharedScope } from './shared-scope';

describe('evaluateNative', () => {
  it('reads the module a bundle exports, with its pages, nav and panels', () => {
    const module = evaluateNative(notesNative(), nativeSharedScope());

    expect(module.id).toBe('tv.acme.notes');
    expect(module.routes?.map((route) => route.path)).toEqual(['notes', 'notes/archive']);
    expect(module.navItems).toEqual([
      { label: 'Notes', section: 'acquisition', to: '/admin/notes' },
    ]);
    expect(module.settingsPanels?.map((panel) => panel.id)).toEqual(['general']);
    expect(module.locales).toEqual({ en: { heading: 'Every note' } });
  });

  it('puts the shared modules where the bundle reads them', () => {
    const shared = nativeSharedScope();

    evaluateNative(notesNative(), shared);

    expect(Reflect.get(globalThis, SHARED_GLOBAL)).toBe(shared);
    expect(shared['@tanstack/react-router']).toBe(ROUTER_STAND_IN);
  });

  it('fails a bundle that reads a module the app does not provide', () => {
    expect(() => evaluateNative(THROWING_NATIVE, nativeSharedScope())).toThrow(
      'the host provides no "react-dom"',
    );
  });

  it('fails a bundle that exports something other than a module', () => {
    expect(() => evaluateNative(EMPTY_NATIVE, nativeSharedScope())).toThrow(
      'native.js exports no module',
    );
  });

  it('refuses a script too long to be a module frontend', () => {
    const huge = `exports.default = "${'x'.repeat(8 * 1024 * 1024)}";`;

    expect(() => evaluateNative(huge, {})).toThrow('native.js is longer than');
  });
});

describe('nativeSharedScope', () => {
  it('gives each client domain its own entry and the web renderer none', () => {
    const shared = nativeSharedScope();

    expect(shared['@kromatv/client/modules']).toBeDefined();
    expect('react-dom' in shared).toBe(true);
    expect(shared['react-dom']).toBeUndefined();
  });
});
