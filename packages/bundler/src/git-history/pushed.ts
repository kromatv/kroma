/** Adds `value` to the list `map` holds under `key`, starting one where it holds none. */
export function push<T>(map: Map<string, T[]>, key: string, value: T): void {
  const held = map.get(key);
  if (held) {
    held.push(value);
  } else {
    map.set(key, [value]);
  }
}
