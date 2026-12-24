declare module 'react-native/Libraries/Animated/createAnimatedComponent' {
  import type { ComponentType } from 'react';

  export function unstable_createAnimatedComponentWithAllowlist<P>(
    component: ComponentType<P>,
    allowlist: { readonly style: Readonly<Record<string, true>> },
  ): ComponentType<P>;
}
