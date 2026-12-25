// @vitest-environment jsdom
import { act, render } from '@testing-library/react';
import { StrictMode } from 'react';
import { describe, expect, it } from 'vitest';
import { Box } from '../components/atoms/box';
import { Text } from '../components/atoms/text';
import { KitProvider } from '../configure';
import { styles, useStyles } from '#ui/core/styles';
import { createTheme, type ThemeRuntime } from './theme';
import { useThemeControls } from './use-theme.hook';

const s = styles({ panel: { bg: 'accent', px: 8, '@lg': { px: 32 } } });
function Probe({ capture }: Readonly<{ capture: (controls: ThemeRuntime) => void }>) {
  capture(useThemeControls());
  return (
    <Box testID="panel" style={s.panel}>
      <Text variant="body">Root</Text>
    </Box>
  );
}

const sm = styles({ box: { bg: 'accent' } });
const md = styles({ box: { bg: 'bg' } });

function Picked({ small }: Readonly<{ small: boolean }>) {
  const look = useStyles(small ? sm : md);
  return <Box testID="picked" style={look.box} />;
}

const steps = (root: { container: HTMLElement }) =>
  root.container.querySelector('[data-kroma-bp]')?.getAttribute('data-kroma-bp');

describe('owned styling roots', () => {
  it('isolates palettes, responsive declarations and subsequent theme swaps', () => {
    const a = { controls: undefined as ThemeRuntime | undefined };
    const b = { controls: undefined as ThemeRuntime | undefined };
    const first = createTheme({ colors: { accent: '#FF0000' } });
    const second = createTheme({ colors: { accent: '#0000FF' } });
    const left = render(
      <KitProvider config={{ theme: first, designWidth: 320 }}>
        <Probe
          capture={(v) => {
            a.controls = v;
          }}
        />
      </KitProvider>,
    );
    const right = render(
      <KitProvider config={{ theme: second, designWidth: 1920 }}>
        <Probe
          capture={(v) => {
            b.controls = v;
          }}
        />
      </KitProvider>,
    );
    // Both roots are mounted simultaneously; bind queries to their own containers.
    const leftNode = left.container.querySelector('[data-testid="panel"]') as HTMLElement;
    const rightNode = right.container.querySelector('[data-testid="panel"]') as HTMLElement;
    expect(getComputedStyle(leftNode).paddingLeft).toBe('8px');
    expect(getComputedStyle(rightNode).paddingLeft).toBe('32px');
    expect(getComputedStyle(leftNode).backgroundColor).toBe('rgb(255, 0, 0)');
    expect(getComputedStyle(rightNode).backgroundColor).toBe('rgb(0, 0, 255)');
    act(() => a.controls?.setTheme(createTheme({ colors: { accent: '#00FF00' } })));
    expect(getComputedStyle(leftNode).backgroundColor).toBe('rgb(0, 255, 0)');
    expect(getComputedStyle(rightNode).backgroundColor).toBe('rgb(0, 0, 255)');
    expect(b.controls?.activeTheme()).toBe(second);
    left.unmount();
    expect(right.container.querySelector('[data-kroma-theme]')).not.toBeNull();
    right.unmount();
    expect(document.querySelectorAll('style[id^="kroma-theme-"]')).toHaveLength(0);
  });

  it('binds a set picked at render to the root around it', () => {
    const theme = createTheme({ colors: { accent: '#FF0000' } });

    const view = render(
      <KitProvider config={{ theme }}>
        <Picked small />
      </KitProvider>,
    );

    expect(getComputedStyle(view.getByTestId('picked')).backgroundColor).toBe('rgb(255, 0, 0)');
  });

  it('publishes and removes scoped sheets through StrictMode and nested widths', () => {
    const theme = createTheme({ colors: { accent: '#F01020' } });
    const view = render(
      <StrictMode>
        <KitProvider config={{ theme, ground: 'dark', designWidth: 1920 }}>
          <KitProvider config={{ designWidth: 320 }}>
            <Probe capture={() => {}} />
          </KitProvider>
        </KitProvider>
      </StrictMode>,
    );
    const hosts = view.container.querySelectorAll('[data-kroma-bp]');
    expect(hosts).toHaveLength(2);
    expect(hosts[0]?.getAttribute('data-kroma-bp')).toBe('base md lg tv');
    expect(hosts[1]?.getAttribute('data-kroma-bp')).toBe('base');
    expect(view.container.querySelectorAll('[data-kroma-theme]')).toHaveLength(1);
    expect(document.querySelectorAll('style[id^="kroma-theme-"]')).toHaveLength(1);
    expect(getComputedStyle(view.getByTestId('panel')).paddingLeft).toBe('8px');
    view.unmount();
    expect(document.querySelectorAll('style[id^="kroma-theme-"]')).toHaveLength(0);
  });

  it('measures the surface again once a root drops the width it was pinned at', () => {
    const measured = render(
      <KitProvider config={{}}>
        <Probe capture={() => {}} />
      </KitProvider>,
    );
    const view = render(
      <KitProvider config={{ designWidth: 1920 }}>
        <Probe capture={() => {}} />
      </KitProvider>,
    );

    expect(steps(view)).toBe('base md lg tv');

    view.rerender(
      <KitProvider config={{}}>
        <Probe capture={() => {}} />
      </KitProvider>,
    );

    expect(steps(view)).toBe(steps(measured));
    expect(steps(view)).not.toBe('base md lg tv');
  });
});
