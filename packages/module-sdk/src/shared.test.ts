import { describe, expect, it } from 'vitest';
import { nativeEntryUrl, remoteEntryUrl, SHARED_MODULES, sharedKey } from './shared';

describe('sharedKey', () => {
  it('hands a shared package back by its own name', () => {
    for (const spec of SHARED_MODULES) {
      expect(sharedKey(spec)).toBe(spec);
    }
  });

  it('reads the public package name as the SDK itself', () => {
    expect(sharedKey('@kromatv/sdk')).toBe('@kromatv/module-sdk');
    expect(sharedKey('@kromatv/sdk/shared')).toBeNull();
  });

  it('provides every client domain without listing them', () => {
    expect(sharedKey('@kromatv/client/requests')).toBe('@kromatv/client/requests');
    expect(sharedKey('@kromatv/client/media')).toBe('@kromatv/client/media');
    expect(sharedKey('@kromatv/client/Requests')).toBeNull();
  });

  it('folds a deep kit import onto the barrel the host holds', () => {
    expect(sharedKey('@kromatv/ui/kit/atoms/button')).toBe('@kromatv/ui/kit');
    expect(sharedKey('@kromatv/ui/kit/molecules/field')).toBe('@kromatv/ui/kit');
  });

  it('leaves a package the bundle carries itself alone', () => {
    expect(sharedKey('zod')).toBeNull();
    expect(sharedKey('@tabler/icons-react')).toBeNull();
    expect(sharedKey('@kromatv/ui/tokens/colors')).toBeNull();
    expect(sharedKey('./local')).toBeNull();
  });
});

describe('remoteEntryUrl', () => {
  it('points at the fe directory the server serves for the module', () => {
    expect(remoteEntryUrl('http://kroma.local:4040', 'tv.acme.notes')).toBe(
      'http://kroma.local:4040/modules/tv.acme.notes/remoteEntry.js',
    );
  });

  it('pins the revision the module list named beside the id', () => {
    expect(remoteEntryUrl('http://kroma.local:4040', 'tv.acme.notes', '3f2a9c1d8e7b6a50')).toBe(
      'http://kroma.local:4040/modules/tv.acme.notes@3f2a9c1d8e7b6a50/remoteEntry.js',
    );
  });
});

describe('nativeEntryUrl', () => {
  it('points at the native script beside the remote entry', () => {
    expect(nativeEntryUrl('http://kroma.local:4040', 'tv.acme.notes')).toBe(
      'http://kroma.local:4040/modules/tv.acme.notes/native.js',
    );
  });

  it('pins the revision the module list named, as the remote entry does', () => {
    expect(nativeEntryUrl('http://kroma.local:4040', 'tv.acme.notes', '3f2a9c1d8e7b6a50')).toBe(
      'http://kroma.local:4040/modules/tv.acme.notes@3f2a9c1d8e7b6a50/native.js',
    );
  });
});
