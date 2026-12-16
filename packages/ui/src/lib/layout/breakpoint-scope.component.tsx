import { type ReactNode, useEffect, useRef, useState } from 'react';
import { type LayoutChangeEvent, type StyleProp, View, type ViewStyle } from 'react-native';
import { StyleRuntimeProvider, useStyleRuntime } from '#ui/core/style-context';
import { createStyleRuntime, type StyleRuntime } from '#ui/core/style-runtime';
import { ThemeHost } from '#ui/core/theme-host.component';
import { BREAKPOINTS, breakpoint } from '#ui/core/tokens';
import { useBreakpointIndex } from '#ui/core/use-breakpoint.hook';

interface BreakpointScopeProps {
  /** The measured box: give it the room the scope stands for, a pane's `flex: 1`. */
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}

const widthOfStep = (index: number): number => breakpoint[BREAKPOINTS[index] ?? 'base'];

function useScopedRuntime(): {
  runtime: StyleRuntime;
  onLayout: (event: LayoutChangeEvent) => void;
} {
  const parent = useStyleRuntime();
  const inherited = useBreakpointIndex();
  const [runtime] = useState(() =>
    createStyleRuntime({ designWidth: widthOfStep(inherited) }, parent),
  );
  const measured = useRef(false);
  useEffect(() => {
    if (!measured.current) {
      runtime.breakpoints.pinDesignWidth(widthOfStep(inherited));
    }
  }, [runtime, inherited]);
  const onLayout = (event: LayoutChangeEvent) => {
    measured.current = true;
    runtime.breakpoints.pinDesignWidth(event.nativeEvent.layout.width);
  };
  return { runtime, onLayout };
}

/** Gives everything inside it the breakpoint of its own width rather than the
 *  window's: `useBreakpoint()`, a responsive prop and `useStyles` in a pane
 *  follow the pane. Until it is first measured it keeps the step it was
 *  rendered at, so nothing changes shape before the pane has a width. */
export function BreakpointScope({ style, children }: Readonly<BreakpointScopeProps>) {
  const { runtime, onLayout } = useScopedRuntime();
  return (
    <View style={style} onLayout={onLayout}>
      <StyleRuntimeProvider runtime={runtime}>
        <ThemeHost runtime={runtime} themeScope={false}>
          {children}
        </ThemeHost>
      </StyleRuntimeProvider>
    </View>
  );
}

export type { BreakpointScopeProps };
