// Metro's babel transformer, wrapped for the five rewrites Metro cannot do on
// its own. A `.mdx` file is compiled to a React component before babel ever
// sees it:
//
//   import Docs from './list-row.docs.mdx'   ->   a component
//
// and the kit's `WEB` platform constant is collapsed to a literal (see
// inline-platform.cjs), so Metro's own constant folding deletes web-only
// branches from a release bundle the way it already deletes `Platform.OS` ones.
// Then every component that reads a set of styles is given the hook that binds
// it to its styling root (packages/ui/vite/bind), before the React Compiler
// decides what a render may keep. Last, every component the kit's doors export
// is given its public name, by the same door walk the browser build runs
// (packages/ui/vite/names). In a release bundle of a client that asks for it,
// every import is also sent to the file that declares the name: Metro keeps all
// that a door of the kit exports, drawn or not.
//
// Vite spells that `@mdx-js/rollup`; `babelTransformerPath` is Metro's
// equivalent hook, which is why a story's `.docs.mdx` renders on a television
// and not only in a browser. `resolver.sourceExts` has to name `mdx` too, or
// the file is not in Metro's file map at all - see
// clients/expo-build/metro-workspace.ts.
//
// It lives HERE rather than beside that config because `@mdx-js/mdx` is
// ESM-only and resolves from the file importing it: this package declares it,
// and `clients/expo-build` is not a package with anything to resolve from.
//
// `.cjs`: a transformer is `require`d by Metro's worker processes, which run
// under plain node with no TypeScript loader. The compiler options themselves
// live in `mdx.mjs`, shared with the Vite half.

// The transformer this one wraps. Metro forwards none of its own config to a
// babel transformer, and `@expo/metro-config` is a transitive dependency of the
// CLIENT, so the path travels through the environment the workers inherit.
const UPSTREAM = 'KROMA_METRO_BABEL_TRANSFORMER';

// The specifiers the client answers with files of its own, as JSON. Its presence
// is what asks for direct imports.
const DIRECT = 'KROMA_METRO_DIRECT_IMPORTS';

const { createHash } = require('node:crypto');
const { readdirSync, readFileSync } = require('node:fs');
const path = require('node:path');
const { inlinePlatformConst } = require('./inline-platform.cjs');

const REPO_ROOT = path.join(__dirname, '..', '..', '..', '..');

let loading;

let walked;

let bind;

let direct;

function upstream() {
  const at = process.env[UPSTREAM];
  if (!at) {
    throw new Error(
      `${UPSTREAM} is not set: this transformer only wraps another one, and ` +
        'expoWorkspaceConfig is what hands it the path.',
    );
  }
  return require(at);
}

// Cached as the PROMISE, so concurrent transforms in one worker load the ESM
// compiler once.
function compiler() {
  loading ??= import('../mdx/mdx.mjs');
  return loading;
}

function kitNames() {
  if (process.env.KROMA_NAMES === '0') {
    return null;
  }
  if (!walked) {
    const { appendNames, namesHash, walkKit } = require('@kromatv/ui/vite');
    const walk = walkKit(REPO_ROOT);
    walked = { appendNames, walk, hash: namesHash(walk) };
  }
  return walked;
}

function withBoundStyles(source, file) {
  bind ??= require('@kromatv/ui/vite').styleBinder(REPO_ROOT);
  return bind(source, file)?.code ?? source;
}

function withNames(source, file) {
  const kit = kitNames();
  const named = kit?.walk.names.get(file);
  return named ? kit.appendNames(source, file, named).code : source;
}

function repository() {
  const own = process.env[DIRECT];
  return own ? { root: REPO_ROOT, own: JSON.parse(own) } : null;
}

async function withDirectImports(source, file, { dev }) {
  const asked = dev ? null : repository();
  if (!asked) {
    return source;
  }
  direct ??= require('../direct-imports/repository-imports.ts').repositoryImports(asked);
  return direct.rewrite(source, file);
}

function doors() {
  const asked = repository();
  return asked ? require('../direct-imports/repository-imports.ts').doorsHash(asked) : 'as written';
}

async function transform({ src, filename, options, plugins }) {
  let source = src;
  if (filename.endsWith('.mdx')) {
    const { compileMdx } = await compiler();
    source = await compileMdx(src, filename);
  }
  source = inlinePlatformConst(source, options.platform);
  const file = path.resolve(options.projectRoot ?? '', filename);
  source = withNames(withBoundStyles(source, file), file);
  source = await withDirectImports(source, file, options);
  return upstream().transform({ src: source, filename, options, plugins });
}

const MDX_DIR = path.join(__dirname, '..', 'mdx');

const DIRECT_DIR = path.join(__dirname, '..', 'direct-imports');

const KIT_PASSES = path.join(REPO_ROOT, 'packages/ui/vite');

function sourcesIn(dir, extension) {
  const names = readdirSync(dir).filter((name) => name.endsWith(extension));
  return Buffer.concat(names.map((name) => readFileSync(path.join(dir, name))));
}

// Hashed rather than versioned by hand. Metro's transform cache keys on this,
// and a `.mdx` already compiled stays compiled: without the hash, editing the
// options in mdx.mjs leaves every native bundle serving the output of the
// options before the edit, with nothing to say so.
function getCacheKey() {
  const parent = upstream();
  const inherited = typeof parent.getCacheKey === 'function' ? parent.getCacheKey() : '';
  const own = createHash('sha256')
    .update(readFileSync(__filename))
    .update(sourcesIn(MDX_DIR, '.mjs'))
    .update(sourcesIn(path.join(KIT_PASSES, 'bind'), '.ts'))
    .update(readFileSync(path.join(KIT_PASSES, 'atomic/module-scope.ts')))
    .update(readFileSync(path.join(KIT_PASSES, 'names/append.ts')))
    .update(kitNames()?.hash ?? 'unnamed')
    .update(sourcesIn(DIRECT_DIR, '.ts'))
    .update(doors())
    .digest('hex');
  return `${inherited}$${own}`;
}

module.exports = { getCacheKey, transform };
