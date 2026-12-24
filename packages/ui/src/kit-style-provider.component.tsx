import { type ReactNode, useEffect, useRef, useState } from 'react';
import { StyleRuntimeProvider, useStyleRuntimeParent } from './core/style-context';
import {
  createStyleRuntime,
  type StyleRuntime,
  type StyleRuntimeOptions,
} from './core/style-runtime';
import { ThemeHost } from './core/theme-host.component';

interface KitStyleProviderProps {
  config: Readonly<StyleRuntimeOptions>;
  children?: ReactNode;
}

/** Hands a root its theme, ground and width, or leaves those of the root around
 *  it. Owning one it did not own remounts what is inside. */
export function KitStyleProvider({ config, children }: Readonly<KitStyleProviderProps>) {
  const parent = useStyleRuntimeParent();
  const ownsTheme = !parent || config.theme !== undefined || config.ground !== undefined;
  const ownsWidth = !parent || config.designWidth !== undefined;
  if (!ownsTheme && !ownsWidth) {
    return children;
  }
  return (
    <OwnedStyles key={`${ownsTheme}:${ownsWidth}`} config={config} parent={parent ?? undefined}>
      {children}
    </OwnedStyles>
  );
}

function usePinnedWidth(runtime: StyleRuntime, width: number | undefined): void {
  const placed = useRef(false);
  useEffect(() => {
    if (width !== undefined) {
      runtime.breakpoints.pinDesignWidth(width);
      placed.current = true;
    } else if (placed.current) {
      runtime.breakpoints.pinDesignWidth();
      placed.current = false;
    }
  }, [width, runtime]);
}

function OwnedStyles({
  config,
  parent,
  children,
}: Readonly<KitStyleProviderProps & { parent?: StyleRuntime }>) {
  const [runtime] = useState(() => createStyleRuntime(config, parent));
  useEffect(() => runtime.breakpoints.retain(), [runtime]);
  useEffect(() => {
    if (config.ground && config.ground !== runtime.mode()) {
      runtime.setMode(config.ground);
    }
  }, [config.ground, runtime]);
  useEffect(() => {
    if (config.theme) {
      runtime.theme.setTheme(config.theme);
    }
  }, [config.theme, runtime]);
  usePinnedWidth(runtime, config.designWidth);
  return (
    <StyleRuntimeProvider runtime={runtime}>
      <ThemeHost runtime={runtime} themeScope={runtime.theme !== parent?.theme}>
        {children}
      </ThemeHost>
    </StyleRuntimeProvider>
  );
}
