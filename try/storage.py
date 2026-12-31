path = 'clients/mobile/src/lib/storage.ts'
source = open(path).read()
line = "import * as SecureStore from 'expo-secure-store';\n"
assert line in source
store = """const kept: Promise<Map<string, string>> = fetch('http://localhost:4144/__held')
  .then((answer) => answer.json())
  .then((all: Record<string, string>) => new Map(Object.entries(all)));
const SecureStore = {
  getItemAsync: async (key: string): Promise<string | null> => (await kept).get(key) ?? null,
  setItemAsync: async (key: string, value: string): Promise<void> => {
    (await kept).set(key, value);
  },
  deleteItemAsync: async (key: string): Promise<void> => {
    (await kept).delete(key);
  },
};

"""
source = source.replace(line, '')
at = source.index('const ACCOUNTS_KEY')
open(path, 'w').write(source[:at] + store + source[at:])
