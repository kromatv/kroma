// One React 19 compiler pass shared by Vite and source audits.
// Preserve JSX: the host bundler still owns Refresh and platform JSX lowering.
const { transformSync } = require('oxc-transform-react');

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

function compileReactSource(source, id, { sourcemap = true, reportDiagnostics = false } = {}) {
  const filename = sourceFileOf(id);
  if (filename === null) {
    return null;
  }
  const result = transformSync(filename, source, {
    sourcemap,
    jsx: 'preserve',
    reactCompiler: { target: '19', reportDiagnostics },
  });
  if (result.fatal) {
    throw new SyntaxError(
      `${filename}: ${result.errors.map((error) => error.codeframe ?? error.message).join('\n')}`,
    );
  }
  return result;
}
module.exports = { compileReactSource };
