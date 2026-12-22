/** One branch of the engine gate. The last tier carries no probe: it is the
 * fallback every engine below the one above it falls into. */
export interface GateTier {
  dir: string;
  probe?: string;
}

interface ModernTier {
  js: string;
  css: string;
  preloads: (string | undefined)[];
}

const MODULE_SCRIPT = /<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/;
const STYLESHEET = /<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/;
const MODULE_PRELOAD = /<link rel="modulepreload"[^>]*href="([^"]+)"[^>]*>/g;
// Whitespace AFTER the tag, not before it: a leading `\s*` backtracks through
// the whole indent run at every position the literal then fails to match.
const PRELOAD_LINE = /<link rel="modulepreload"[^>]*>\s*/g;

function branchOf({ dir, probe }: GateTier): string {
  const open = probe ? `else if (${probe}) {` : 'else {';
  return `        ${open}
          css = './${dir}/style.css';
          src = './${dir}/index.js';
        }`;
}

const chosenTier = ({ js, css }: ModernTier, tiers: readonly GateTier[]) => `<script>
      /* Engine gate, newest first: Chrome 99+ (cascade layers) takes the modern
         ESM bundle, and each older tier claims what the one above it cannot run. */
      (function () {
        var css, src;
        var modern = typeof window.CSSLayerBlockRule !== 'undefined';
        if (modern) {
          css = '${css}';
          src = '${js}';
        }
${tiers.map(branchOf).join('\n')}`;

const loadedTier = ({ preloads }: ModernTier) => `
        var link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = css;
        document.head.appendChild(link);
        var script = document.createElement('script');
        if (modern) {
          var pre = ${JSON.stringify(preloads)};
          for (var i = 0; i < pre.length; i++) {
            var l = document.createElement('link');
            l.rel = 'modulepreload';
            l.crossOrigin = '';
            l.href = pre[i];
            document.head.appendChild(l);
          }
          script.type = 'module';
          script.crossOrigin = '';
        }
        script.src = src;
        document.body.appendChild(script);
      })();
    </script>`;

/**
 * A modern build's document with its one bundle replaced by a loader: Chrome
 * 99+ (probed through CSSLayerBlockRule) takes the untouched ESM bundle, and
 * anything older the first tier whose probe holds. The loader is ES5, the one
 * script every engine parses. The modulepreloads move inside the gate: left in
 * the document, an old engine fetches every modern chunk it cannot run before
 * the legacy bundle it needs even starts.
 */
export function gatedDocument(html: string, tiers: readonly GateTier[]): string {
  const js = MODULE_SCRIPT.exec(html);
  const css = STYLESHEET.exec(html);
  if (!js?.[1] || !css?.[1]) {
    throw new Error(
      'legacy-finalize: modern <script type=module> / stylesheet not found in dist/index.html',
    );
  }
  const preloads = [...html.matchAll(MODULE_PRELOAD)].map(([, href]) => href);
  const modern = { js: js[1], css: css[1], preloads };
  return html
    .replace(PRELOAD_LINE, '')
    .replace(js[0], '')
    .replace(css[0], '')
    .replace('</body>', `${chosenTier(modern, tiers)}${loadedTier(modern)}\n  </body>`);
}
