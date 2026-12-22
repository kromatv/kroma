/** Follows an event of the window, in the shape `useSyncExternalStore` subscribes with. */
export const onWindow = (type: keyof WindowEventMap) => (changed: () => void) => {
  addEventListener(type, changed);
  return () => removeEventListener(type, changed);
};
