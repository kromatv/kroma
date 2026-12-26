const path = require('node:path');
const { createRequire } = require('node:module');

const URL_OF = '?url';
const MODEL_URL = `.glb${URL_OF}`;

/** Lets an Expo client draw the Kromies: their models are files of the app, and React Three Fiber
 *  comes without its native entry, which rewrites `Blob` for the whole app and loads a second
 *  three.js that calls Node. */
function withKromies(config, workspaceRoot) {
  const kromies = createRequire(path.join(workspaceRoot, 'packages/kromies/package.json'));
  const fiber = path.join(
    path.dirname(kromies.resolve('@react-three/fiber/package.json')),
    'dist/react-three-fiber.esm.js',
  );
  const { resolveRequest, assetExts } = config.resolver;
  config.resolver.assetExts = [...assetExts, 'glb'];
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    if (moduleName === '@react-three/fiber') {
      return { type: 'sourceFile', filePath: fiber };
    }
    const name = moduleName.endsWith(MODEL_URL) ? moduleName.slice(0, -URL_OF.length) : moduleName;
    return resolveRequest(context, name, platform);
  };
  return config;
}

module.exports = { withKromies };
