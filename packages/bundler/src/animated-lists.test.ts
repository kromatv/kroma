import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { build, type Rolldown } from 'vite';
import { expect, it } from 'vitest';
import { animatedLists } from './animated-lists';

const rnw = dirname(createRequire(import.meta.url).resolve('react-native-web/package.json'));
const ANIMATED = join(rnw, 'dist/vendor/react-native/Animated/Animated.js');

const built = (load?: () => string) =>
  build({
    configFile: false,
    logLevel: 'silent',
    build: {
      write: false,
      minify: false,
      rolldownOptions: {
        input: ANIMATED,
        external: /^react(-dom)?(\/|$)/,
        preserveEntrySignatures: 'strict',
      },
    },
    plugins: [animatedLists(), load ? { name: 'given', load } : []],
  });

const chunksOf = (result: Awaited<ReturnType<typeof built>>): Rolldown.OutputChunk[] =>
  [result]
    .flat()
    .flatMap((bundle) => ('output' in bundle ? bundle.output : []))
    .filter((file) => file.type === 'chunk');

const listsIn = (chunks: readonly Rolldown.OutputChunk[]) =>
  chunks
    .flatMap((chunk) => Object.keys(chunk.modules))
    .filter((id) => /\/exports\/(Flat|Section)List\/index\.js$/.test(id));

it('loads the two lists apart from what is animated', async () => {
  const chunks = chunksOf(await built());

  const entry = chunks.filter((chunk) => chunk.isEntry);
  const ahead = chunks.filter(({ fileName }) => entry[0]?.imports.includes(fileName));
  expect(listsIn(chunks)).toHaveLength(2);
  expect(listsIn([...entry, ...ahead])).toEqual([]);
  expect(entry[0]?.dynamicImports).toHaveLength(2);
});

it('fails the build of a react-native-web that names its lists another way', async () => {
  await expect(built(() => 'export default {};')).rejects.toThrow(
    'no longer imports its two lists',
  );
});
