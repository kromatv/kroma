// One React 19 compiler pass shared by Vite and source audits.
// Preserve JSX: the host bundler still owns Refresh and platform JSX lowering.
const { transform, transformSync } = require('oxc-transform-react');

const AS_TEXT = /(?:^|&)(?:raw|url)(?:&|$)/;
const SOURCE = /\.(?:[cm]?[jt]sx?)$/;
const DECLARATION = /\.d\.[cm]?ts$/;

function sourceFileOf(id) {
  const [filename, query = ''] = id.split('?');
  const foreign = id.includes('node_modules') || id.startsWith('\0');
  if (foreign || AS_TEXT.test(query) || DECLARATION.test(filename)) {
    return null;
  }
  return SOURCE.test(filename) ? filename : null;
}

function optionsOf({ sourcemap = true, reportDiagnostics = false } = {}) {
  return { sourcemap, jsx: 'preserve', reactCompiler: { target: '19', reportDiagnostics } };
}

function compiled(filename, result) {
  if (result.fatal) {
    throw new SyntaxError(
      `${filename}: ${result.errors.map(({ codeframe, message }) => [codeframe, message].find(Boolean)).join('\n')}`,
    );
  }
  return result;
}

function compileReactSource(source, id, options) {
  const filename = sourceFileOf(id);
  return filename === null
    ? null
    : compiled(filename, transformSync(filename, source, optionsOf(options)));
}

async function compileReactSourceOffThread(source, id, options) {
  const filename = sourceFileOf(id);
  return filename === null
    ? null
    : compiled(filename, await transform(filename, source, optionsOf(options)));
}

module.exports = { compileReactSource, compileReactSourceOffThread };
