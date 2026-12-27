/* oxlint-disable */
import * as FileSystem from 'expo-file-system/legacy';

const PATH = `${FileSystem.cacheDirectory}lab-keys.json`;
type Keys = Record<string, string>;
let held: Promise<Keys> | null = null;
const read = (): Promise<Keys> =>
  (held ??= FileSystem.readAsStringAsync(PATH)
    .then((text) => JSON.parse(text) as Keys)
    .catch(() => ({}) as Keys));
let turn: Promise<void> = Promise.resolve();
const write = (change: (keys: Keys) => void): Promise<void> => {
  turn = turn
    .then(async () => {
      const keys = await read();
      change(keys);
      await FileSystem.writeAsStringAsync(PATH, JSON.stringify(keys));
    })
    .catch((error) => console.warn('lab keys', String(error)));
  return turn;
};

export const getItemAsync = async (key: string, _options?: unknown): Promise<string | null> => {
  await turn;
  return (await read())[key] ?? null;
};
export const setItemAsync = (key: string, value: string, _options?: unknown) =>
  write((keys) => {
    keys[key] = value;
  });
export const deleteItemAsync = (key: string, _options?: unknown) =>
  write((keys) => {
    delete keys[key];
  });
export const canUseBiometricAuthentication = () => false;
