import type { Plugin } from 'vite';

export interface TvFrameOptions {
  width?: number;
  height?: number;
  enabled?: boolean;
}

const stageCss = (width: number, height: number) => `
/* KROMA dev TV frame injected by vite dev only (see @kromatv/bundler tv-frame.ts) */
html[data-tv-frame="on"], html[data-tv-frame="on"] body {
  height: 100%; margin: 0; overflow: hidden;
  background: #0b0b0d; /* letterbox bars */
}
html[data-tv-frame="on"] #root {
  position: fixed; top: 50%; left: 50%;
  width: ${width}px; height: ${height}px;
  transform: translate(-50%, -50%) scale(var(--tv-frame-scale, 1));
  transform-origin: center center;
  overflow: hidden; background: #000;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.10), 0 30px 90px rgba(0, 0, 0, 0.7);
}
#kroma-tv-frame-hint {
  position: fixed; right: 12px; bottom: 10px; z-index: 2147483647;
  font: 500 12px/1.4 ui-monospace, "SF Mono", monospace;
  color: rgba(255, 255, 255, 0.6); background: rgba(0, 0, 0, 0.5);
  padding: 4px 9px; border-radius: 7px; pointer-events: none;
  transition: opacity 0.4s ease;
}`;

// Classic (non-module) inline script in <head>: runs during head parse, before
// the deferred app module mounts, so the stage is in place with no layout flash.
const STAGE_SCRIPT = String.raw`(function (W, H) {
  var KEY = 'kroma.tvFrame', root = document.documentElement;
  function fit() {
    root.style.setProperty('--tv-frame-scale', String(Math.min(innerWidth / W, innerHeight / H)));
  }
  var saved; try { saved = localStorage.getItem(KEY); } catch (e) {}
  var on = saved !== '0';
  var hint, hintTimer;
  function showHint() {
    if (!document.body) { document.addEventListener('DOMContentLoaded', showHint, { once: true }); return; }
    if (!hint) { hint = document.createElement('div'); hint.id = 'kroma-tv-frame-hint'; document.body.appendChild(hint); }
    hint.textContent = on ? (W + '\u00d7' + H + '  \u00b7  \u0060 to unframe') : ('full window  \u00b7  \u0060 to frame');
    hint.style.opacity = '1';
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () { if (hint) hint.style.opacity = '0'; }, 2600);
  }
  function set(v) {
    on = v;
    root.setAttribute('data-tv-frame', on ? 'on' : 'off');
    try { localStorage.setItem(KEY, on ? '1' : '0'); } catch (e) {}
    fit(); showHint();
  }
  root.setAttribute('data-tv-frame', on ? 'on' : 'off');
  fit();
  addEventListener('resize', fit, { passive: true });
  addEventListener('keydown', function (e) {
    var tag = ((e.target && e.target.tagName) || '').toUpperCase();
    if (e.key === '\u0060' && tag !== 'INPUT' && tag !== 'TEXTAREA') {
      e.preventDefault(); e.stopImmediatePropagation(); set(!on);
    }
  }, true);
  showHint();
})`;

/**
 * Dev-only TV frame: in `vite dev`, letterboxes the mounted app into a fixed
 * 16:9 stage (1920×1080 by default) scaled to fit the browser window, since
 * desktop Chrome ignores the `<meta name="viewport">` a real TV webview reads
 * for its exact canvas. A `transform` on `#root` becomes the containing block
 * for the app's `position: fixed` full-screen layers, and the injected rules
 * outrank the shell's own html/body/#root rules on specificity, without
 * `!important`.
 *
 * Never runs in `vite build` (`apply: 'serve'`). Press ` (backtick) to toggle
 * framed / full-window; the choice is remembered in localStorage.
 */
export function tvFrame({
  width = 1920,
  height = 1080,
  enabled = true,
}: TvFrameOptions = {}): Plugin {
  return {
    name: 'kroma:tv-frame',
    apply: 'serve',
    transformIndexHtml() {
      if (!enabled) {
        return [];
      }
      return [
        { tag: 'style', injectTo: 'head', children: stageCss(width, height) },
        {
          tag: 'script',
          injectTo: 'head',
          children: `${STAGE_SCRIPT}(${width}, ${height});`,
        },
      ];
    },
  };
}
