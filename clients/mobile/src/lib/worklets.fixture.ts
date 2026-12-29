// Stands in for `react-native-worklets` in every test: one thread, so what is
// scheduled on another runs at once.
export const scheduleOnRN = <Args extends unknown[]>(run: (...args: Args) => void, ...args: Args) =>
  run(...args);
