import { join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type CatalogPath, parseCatalogPath } from '../src/layout.ts';
import { keysByFile, keysOf, scanCatalogs, writeCatalogTypes } from './folder.ts';
import { PROJECT_FILE, readProject } from './project.ts';

const ENGINE = resolve(fileURLToPath(new URL('..', import.meta.url)));
const SOURCE = /\.[cm]?[jt]sx?$/;

function within(root: string, file: string): boolean {
  return file.startsWith(root + sep);
}

function isOwnSource(file: string): boolean {
  return SOURCE.test(file) && !file.endsWith('.d.ts') && !file.includes(`${sep}node_modules${sep}`);
}

/** A catalog folder as it was last read: its files, and the messages the
 *  source language keeps in each. */
export class CatalogIndex {
  readonly root: string;
  source = '';
  files: CatalogPath[] = [];
  keys = new Map<string, string[]>();

  constructor(root: string) {
    this.root = root;
  }

  rescan(): void {
    this.source = readProject(this.root).source;
    this.files = scanCatalogs(this.root);
    this.keys = keysByFile(this.root, this.source, this.files);
    writeCatalogTypes(this.root, this.files);
  }

  /** Reads one saved file again. Only the source language decides which
   *  messages exist, so a file of any other changes nothing here. */
  reread(at: CatalogPath): void {
    if (at.locale === this.source) {
      this.keys.set(at.file, keysOf(this.root, at));
      writeCatalogTypes(this.root, this.files);
    }
  }

  isProject(file: string): boolean {
    return file === join(this.root, PROJECT_FILE);
  }

  holds(file: string): boolean {
    return within(this.root, file) && file.endsWith('.json');
  }

  catalogAt(file: string): CatalogPath | null {
    if (!this.holds(file)) {
      return null;
    }
    const path = file.slice(this.root.length + 1);
    return parseCatalogPath(path.split(sep).join('/'));
  }

  /** Whether a module's literals can name a message: the app's own source,
   *  never the catalogs', the engine's or a dependency's. */
  isReader(id: string): boolean {
    const file = id.replace(/\?.*/s, '');
    if (id.startsWith('\0') || !isOwnSource(file)) {
      return false;
    }
    return !within(this.root, file) && !within(ENGINE, file);
  }
}
