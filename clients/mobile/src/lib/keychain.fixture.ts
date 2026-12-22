interface Protection {
  requireAuthentication?: boolean;
}

/** What the phone's keychain holds in a test, and what its owner does at a
 *  biometric prompt. */
export const keychain = {
  entries: new Map<string, string>(),
  biometrics: true,
  passes: true,
};

/** Empties the keychain and enrols its owner again. */
export function resetKeychain(): void {
  keychain.entries.clear();
  keychain.biometrics = true;
  keychain.passes = true;
}

/** Whether the keychain holds `value` under a key starting with `prefix`. */
export function kept(prefix: string, value: string): boolean {
  return [...keychain.entries].some(([key, held]) => key.startsWith(prefix) && held === value);
}

const refused = () => Promise.reject(new Error('the prompt was refused'));

/** `expo-secure-store` over {@link keychain}. */
export const secureStore = {
  canUseBiometricAuthentication: () => keychain.biometrics,
  getItemAsync: (key: string, { requireAuthentication = false }: Protection = {}) =>
    requireAuthentication && !keychain.passes
      ? refused()
      : Promise.resolve(keychain.entries.get(key) ?? null),
  setItemAsync: (
    key: string,
    value: string,
    { requireAuthentication = false }: Protection = {},
  ) => {
    if (requireAuthentication && !keychain.biometrics) {
      return refused();
    }
    keychain.entries.set(key, value);
    return Promise.resolve();
  },
  deleteItemAsync: (key: string) => {
    keychain.entries.delete(key);
    return Promise.resolve();
  },
};
