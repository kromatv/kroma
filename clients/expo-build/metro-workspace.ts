// Metro for an Expo client in this bun workspace, shared by the mobile app and
// the native TV app.
//
// `react-native` is pinned to the client's own copy for every module in the
// graph: third-party native packages declare a `react-native` peer, which an
// install satisfies with mainline React Native rather than the
// `npm:react-native-tvos` alias this repo pins. Nothing errors: the bundle just
// behaves as if the TV never existed.

const path = require('node:path');
const { createRequire } = require('node:module');

function expoWorkspaceConfig(projectRoot, aliases = {}, ui = {}) {
  const workspaceRoot = path.resolve(projectRoot, '../..');
  // Resolved FROM THE CLIENT: this factory lives outside any client and has no
  // node_modules of its own to resolve expo from. createRequire rather than
  // require.resolve's `paths` option, which Node quietly ignores when this file
  // arrives through the ESM loader (metro.config.ts imports it).
  const clientRequire = createRequire(path.join(projectRoot, 'package.json'));
  const { getDefaultConfig } = clientRequire('expo/metro-config');
  const config = getDefaultConfig(projectRoot);

  config.watchFolders = [workspaceRoot];
  config.resolver.nodeModulesPaths = [
    path.resolve(projectRoot, 'node_modules'),
    path.resolve(workspaceRoot, 'node_modules'),
  ];
  // Workspace packages are symlinked; resolve them from their real path so a
  // single copy of React and React Native is used.
  config.resolver.disableHierarchicalLookup = false;
  config.resolver.unstable_enableSymlinks = true;

  // The workbench discovers its stories with `require.context`; stated rather
  // than left to Metro's default so it cannot break silently.
  config.transformer.unstable_allowRequireContext = true;

  // MDX. `sourceExts` is what puts a `.mdx` in Metro's file map at all (and so
  // within reach of a `require.context`); the transformer is what compiles it
  // to a component. Appended last, so it can never win a resolution a `.ts` or
  // a `.tsx` was going to.
  //
  // The transformer lives in @kromatv/bundler because `@mdx-js/mdx` is ESM-only
  // and resolves from the file importing it, and this directory is not a
  // package. Reached by path rather than by specifier for the same reason.
  config.resolver.sourceExts = [...config.resolver.sourceExts, 'mdx'];
  process.env.KROMA_METRO_BABEL_TRANSFORMER = config.transformer.babelTransformerPath;
  config.transformer.babelTransformerPath = path.join(
    workspaceRoot,
    'packages/bundler/src/metro/mdx-transformer.cjs',
  );

  // Metro ships whatever a module exports, so one button taken from the kit
  // brings every component of it. A client that sets `directImports` has each
  // import of a release bundle sent to the file that declares the name.
  if (ui.directImports) {
    process.env.KROMA_METRO_DIRECT_IMPORTS = JSON.stringify(
      Object.keys(aliases).filter((name) => name.includes('/')),
    );
  }

  const reactNative = path.resolve(projectRoot, 'node_modules/react-native');
  assertReactNativeMatches(projectRoot, reactNative);

  const pinned = {
    // The internal subpath aliases of `@kromatv/ui`, `@kromatv/admin` and
    // `@kromatv/app`, declared in their package.json `imports` and mirrored here
    // because Metro does not read that field.
    '#ui': path.join(workspaceRoot, 'packages', 'ui', 'src'),
    '#admin': path.join(workspaceRoot, 'packages', 'admin', 'src'),
    '#app': path.join(workspaceRoot, 'packages', 'app', 'src'),
    ...aliases,
    'react-native': reactNative,
    'zod/mini': path.join(projectRoot, 'node_modules', 'zod', 'mini', 'index.js'),
  };

  const previous = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    for (const [prefix, target] of Object.entries(pinned)) {
      if (moduleName === prefix || moduleName.startsWith(`${prefix}/`)) {
        const rest = exportedSubpath(target, moduleName.slice(prefix.length));
        return context.resolveRequest(context, path.join(target, rest), platform);
      }
    }
    return (previous ?? context.resolveRequest)(context, moduleName, platform);
  };

  // What the kit needs a bundler to know, shared with the Vite shells: today,
  // the icon subset (@kromatv/ui otherwise ships all 6167 Tabler glyphs, because
  // they resolve by name).
  const { kromaUi } = clientRequire('@kromatv/ui/bundler');
  return kromaUi.metro(config, { repoRoot: workspaceRoot, icons: ui.icons });
}

// What every component reads: asking for each again at every use only makes the bundle heavier.
const READ_BY_ALL = [
  'React',
  'react',
  'react/jsx-dev-runtime',
  'react/jsx-runtime',
  'react/compiler-runtime',
  'react-native',
];

/** Has a module run when what it exports is first used, instead of all of them before the first
 *  drawing, and remember that it did. */
function loadsWhenFirstUsed(config) {
  const transform = {
    experimentalImportSupport: true,
    inlineRequires: true,
    nonInlinedRequires: READ_BY_ALL,
    unstable_memoizeInlineRequires: true,
  };
  config.transformer.getTransformOptions = () => Promise.resolve({ transform });
  return config;
}

function exportedSubpath(target, rest) {
  if (!rest) {
    return rest;
  }
  let exportsMap;
  try {
    exportsMap = require(path.join(target, 'package.json')).exports;
  } catch {
    return rest;
  }
  const entry = exportsMap?.[`.${rest}`];
  const file = typeof entry === 'string' ? entry : entry?.default;
  return typeof file === 'string' ? file : rest;
}

function assertReactNativeMatches(projectRoot, reactNative) {
  const declared = require(path.join(projectRoot, 'package.json')).dependencies?.['react-native'];
  if (typeof declared !== 'string' || !declared.startsWith('npm:')) {
    return;
  }
  // "npm:react-native-tvos@0.88.0-0" -> "react-native-tvos"
  const expected = declared.slice(4).split('@').find(Boolean);
  const actual = require(path.join(reactNative, 'package.json')).name;
  if (actual === expected) {
    return;
  }
  throw new Error(
    `Metro would bundle "${actual}" but ${path.basename(projectRoot)} pins ` +
      `"${expected}". Reinstall (bun install) before bundling: a mismatch here ` +
      'builds cleanly and then behaves as if the platform did not exist.',
  );
}

module.exports = { expoWorkspaceConfig, loadsWhenFirstUsed };
