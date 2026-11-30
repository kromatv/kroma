import { describe, expect, it } from 'vitest';
import { withVersion } from './manifest-version';

describe('withVersion', () => {
  it('changes the version and leaves every other byte as written', () => {
    const manifest =
      '{\n  "schemaVersion": 3,\n  "id": "tv.acme.notes",\n  "version" : "0.1.0",\n  "name": "Notes"\n}\n';

    expect(withVersion(manifest, '0.1.7')).toBe(
      '{\n  "schemaVersion": 3,\n  "id": "tv.acme.notes",\n  "version" : "0.1.7",\n  "name": "Notes"\n}\n',
    );
  });
});
