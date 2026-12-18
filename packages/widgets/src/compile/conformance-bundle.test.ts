import { describe, expect, it } from 'vitest';
import { CONFORMANCE_WIDGET } from './conformance.fixture';
import { compileBundle } from './define-widget';
import { kromaTokens } from './tokens';

describe('the conformance bundle', () => {
  it('is what the compiler writes today, so the Swift and Kotlin tests decode the real output', async () => {
    const bundle = compileBundle([CONFORMANCE_WIDGET], kromaTokens());

    await expect(`${JSON.stringify(bundle, null, 2)}\n`).toMatchFileSnapshot(
      '../../conformance/bundle.json',
    );
  });
});
