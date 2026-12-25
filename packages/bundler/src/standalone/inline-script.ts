import { build } from 'esbuild';
import { standaloneOptions } from './standalone-script.ts';

/** A script to write inside a page, bundled into one minified expression. */
export async function inlineScript(entry: string): Promise<string> {
  const { outputFiles } = await build({
    ...standaloneOptions({ entry, outfile: 'inline.js' }),
    external: ['react-native'],
    write: false,
  });
  return outputFiles.map(({ text }) => text.trim()).join('');
}
