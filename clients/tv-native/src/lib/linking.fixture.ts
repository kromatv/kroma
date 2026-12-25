/** What React Native's `Linking` answers, and who listens to it. */
export const linking: {
  initial: string | null;
  initialFails: boolean;
  handler: ((event: { url: string }) => void) | null;
  removed: number;
} = { initial: null, initialFails: false, handler: null, removed: 0 };

/** Puts {@link linking} back to a launch with no link and nobody listening. */
export function resetLinking(): void {
  Object.assign(linking, { initial: null, initialFails: false, handler: null, removed: 0 });
}

/** The `react-native` module a test mocks, whose `Linking` reads {@link linking}. */
export const linkingModule = {
  Linking: {
    getInitialURL: () =>
      linking.initialFails
        ? Promise.reject(new Error('no activity attached'))
        : Promise.resolve(linking.initial),
    addEventListener: (_event: string, handler: (event: { url: string }) => void) => {
      linking.handler = handler;
      return {
        remove: () => {
          linking.removed += 1;
          linking.handler = null;
        },
      };
    },
  },
};
