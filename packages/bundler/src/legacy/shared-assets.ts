import { existsSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Size first: it rejects any genuine mismatch for the price of a stat, and the
// pairs here include an 8 MB video that would otherwise be read twice.
function isSameFile(one: string, other: string): boolean {
  return (
    existsSync(other) &&
    statSync(one).size === statSync(other).size &&
    readFileSync(one).equals(readFileSync(other))
  );
}

interface Prefix {
  from: string;
  to: string;
}

function repoint(path: string, names: readonly string[], { from, to }: Prefix): void {
  if (!existsSync(path)) {
    return;
  }
  const text = names.reduce(
    (rewritten, name) => rewritten.replaceAll(from + name, () => to + name),
    readFileSync(path, 'utf8'),
  );
  writeFileSync(path, text);
}

/**
 * Drops every asset of the `dir` tier that is byte for byte the modern tier's,
 * points the tier's bundle at the copy that stays, and answers the bytes saved.
 * The tiers are separate builds that each emitted their own copy, and content
 * hashing already gave identical bytes identical names.
 *
 * Each file has one prefix, by where its URLs resolve from: the JS against the
 * document (dist/index.html), the stylesheet against itself.
 */
export function dedupeAssets(distDir: string, dir: string): number {
  const own = join(distDir, dir, 'assets');
  const modern = join(distDir, 'assets');
  if (!existsSync(own) || !existsSync(modern)) {
    return 0;
  }
  const shared = readdirSync(own).filter((name) => isSameFile(join(own, name), join(modern, name)));
  if (shared.length === 0) {
    return 0;
  }
  const saved = shared.reduce((total, name) => total + statSync(join(own, name)).size, 0);
  for (const name of shared) {
    rmSync(join(own, name));
  }
  repoint(join(distDir, dir, 'index.js'), shared, {
    from: `./${dir}/assets/`,
    to: './assets/',
  });
  repoint(join(distDir, dir, 'style.css'), shared, { from: './assets/', to: '../assets/' });
  return saved;
}
