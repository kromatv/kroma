// @vitest-environment jsdom

import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { KitProvider } from '#ui/configure';
import { createStyleRuntime } from './style-runtime';
import { StyleRuntimeProvider, useStyleScope } from './style-context';
import { activeTheme, KROMA, KROMA_LIGHT } from './theme';
import { useTheme, useThemeVersion } from './use-theme.hook';

afterEach(cleanup);

function Ground() {
  const read = activeTheme(useStyleScope().theme);
  return <span>{`${useTheme().colors.bg} ${read.colors.bg} ${useThemeVersion()}`}</span>;
}

describe('a compiled component that reads the theme', () => {
  it('reads the new one as soon as it is swapped', () => {
    const runtime = createStyleRuntime({ theme: KROMA });
    const { container } = render(
      <KitProvider>
        <StyleRuntimeProvider runtime={runtime}>
          <Ground />
        </StyleRuntimeProvider>
      </KitProvider>,
    );

    act(() => runtime.theme.setTheme(KROMA_LIGHT));

    const { bg } = runtime.theme.activeTheme().colors;
    expect(container.textContent).toBe(`${bg} ${bg} 2`);
  });
});
