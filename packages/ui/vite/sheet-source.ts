import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';
import * as written from './stylesheet-part.ts';
import type { FontDisplay } from './tokens.ts';

type Parts = typeof written;

const PARTS = fileURLToPath(new URL('./stylesheet-part.ts', import.meta.url));

const WORD = /[\w-]+:?/g;

const isProperty = (word: string) => word.startsWith('--') && word.endsWith(':');

// `--kroma-accent-20`: written by whoever wears it, not by a token file.
const isStep = (property: string) =>
  /^\d[\d_]*:$/.test(property.slice(property.lastIndexOf('-') + 1));

function propertiesOf(parts: Parts): string {
  const words = parts.partCss('tokens', 'swap').match(WORD) ?? [];
  const named = words.filter((word) => isProperty(word) && !isStep(word));
  return [...new Set(named)].join();
}

/** What the design system's stylesheets are written from: the token files as
 *  they were when the process started, or as a dev server last saw them. */
export class SheetSource {
  #parts: Parts = written;

  #reading = { at: 0, isRestated: Promise.resolve(true) };

  part(name: string, display: FontDisplay): string {
    return this.#parts.partCss(name, display);
  }

  expand(code: string, display: FontDisplay): string | null {
    return this.#parts.expandDirectives(code, display);
  }

  namesNewStep(file: string, read: () => string | Promise<string>): Promise<boolean> {
    return this.#parts.namesNewStep(file, read);
  }

  /** Reads the token files again, once for a change, and answers whether they
   *  only give new values to the properties the page already has. */
  readAgain(at: number): Promise<boolean> {
    if (this.#reading.at !== at) {
      this.#reading = { at, isRestated: this.#read() };
    }
    return this.#reading.isRestated;
  }

  async #read(): Promise<boolean> {
    const before = propertiesOf(this.#parts);
    const { module } = await runnerImport<Parts>(PARTS, { configFile: false, logLevel: 'error' });
    this.#parts = module;
    return propertiesOf(module) === before;
  }
}
