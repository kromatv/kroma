import { describe, expect, it } from 'vitest';
import { compileLayers } from './recipe-layers';

describe('compileLayers', () => {
  it.each(['"row"', 'null', '4'])('refuses a base written as %s', (written) => {
    const config = { base: JSON.parse(written) };

    expect(() => compileLayers(config, {})).toThrow('sv: slot "root" must be a style object.');
  });
});
