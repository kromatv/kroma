import { KROMA_PLUS } from '@kromatv/ui/lockup';
import { colors, fonts } from '@kromatv/ui/tokens';

const face = (family: string, file: string) =>
  `@font-face { font-family: "${family}"; src: url("/${file}.woff2") format("woff2"); font-weight: 100 900; font-display: swap; }`;

const TOKENS = `
${face(fonts.display, 'bricolage-grotesque-latin')}
${face(fonts.ui, 'hanken-grotesk-latin')}
:root {
  color-scheme: dark;
  --bg: ${colors.bg}; --surface: ${colors.surface1}; --raised: ${colors.surface2}; --high: ${colors.surface3};
  --line: ${colors.border}; --line-strong: ${colors.borderStrong};
  --text: ${colors.text}; --muted: ${colors.textMuted}; --dim: ${colors.textDim};
  --accent: ${colors.accent}; --accent-hover: ${colors.accentHover}; --ink: ${colors.accentInk};
  --good: ${colors.success}; --bad: ${colors.danger};
  --spectrum: ${KROMA_PLUS.spectrum.join(', ')};
  --display: "${fonts.display}", system-ui, sans-serif; --ui: "${fonts.ui}", system-ui, sans-serif; --mono: ${fonts.mono};
}
`;

const BASE = `
* { box-sizing: border-box; }
body { margin: 0; min-height: 100dvh; background: radial-gradient(60rem 24rem at 50% -10rem, rgb(99 102 241 / .16), transparent), var(--bg); color: var(--text); font: 400 .9375rem/1.5 var(--ui); -webkit-font-smoothing: antialiased; }
main { max-width: 72rem; margin: 0 auto; padding: 0 1.25rem 5rem; }
h1, h2, h3, p, ul { margin: 0; padding: 0; }
h1, h2 { font-family: var(--display); font-weight: 750; letter-spacing: -.02em; line-height: 1.15; }
h1 { font-size: 1.75rem; }
h2 { font-size: 1.125rem; overflow-wrap: anywhere; }
h3 { font-size: .9375rem; font-weight: 600; }
a { color: inherit; text-underline-offset: .2em; text-decoration-color: var(--line-strong); }
.dim { color: var(--muted); font-size: .8125rem; }
.lockup { display: inline-flex; height: 1.5rem; }
.lockup svg { height: 100%; width: auto; }
.bar { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; padding: 1.5rem 0 2.5rem; }
.bar .lockup { margin-right: auto; }
.card { position: relative; border-radius: 1.5rem; background: linear-gradient(180deg, rgb(255 255 255 / .04), transparent 8rem), var(--surface); box-shadow: inset 0 0 0 1px var(--line); padding: 1.5rem; }
.ring::before { content: ""; position: absolute; inset: 0; border-radius: inherit; padding: 1.5px; background: linear-gradient(140deg, var(--spectrum)); mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0); pointer-events: none; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
`;

const CONTROLS = `
form { display: grid; gap: .875rem; }
label { display: grid; gap: .375rem; font-size: .8125rem; font-weight: 500; color: var(--muted); }
input, select, button { font: inherit; min-height: 2.75rem; border: 0; border-radius: .875rem; color: var(--text); }
input, select { width: 100%; padding: 0 .875rem; font-size: 1rem; background: var(--bg); box-shadow: inset 0 0 0 1px var(--line-strong); }
button { padding: 0 1.125rem; font-weight: 600; cursor: pointer; background: var(--raised); box-shadow: inset 0 0 0 1px var(--line); transition: background .15s; }
button:hover { background: var(--high); }
button.main { background: var(--accent); color: var(--ink); box-shadow: none; }
button.main:hover { background: var(--accent-hover); }
button.bad { color: var(--bad); }
button.quiet { background: none; box-shadow: none; color: var(--muted); }
button.quiet:hover { color: var(--text); }
.row { display: flex; flex-wrap: wrap; gap: .5rem; }
.check { display: flex; align-items: center; gap: .625rem; }
.check input { width: 1.125rem; min-height: 1.125rem; accent-color: var(--accent); }
code { font: 600 clamp(.8125rem, 3.6vw, 1.25rem)/1.4 var(--mono); user-select: all; overflow-wrap: anywhere; }
.sheet { width: min(30rem, calc(100vw - 2rem)); max-height: calc(100dvh - 2rem); margin: auto; border: 0; padding: 1.5rem; border-radius: 1.5rem; background: var(--surface); color: var(--text); box-shadow: inset 0 0 0 1px var(--line-strong), 0 2rem 6rem rgb(0 0 0 / .6); overflow-y: auto; }
.sheet::backdrop { background: rgb(0 0 0 / .6); backdrop-filter: blur(6px); }
.sheet header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-bottom: 1.25rem; }
.sheet section + section { margin-top: 1.5rem; border-top: 1px solid var(--line); padding-top: 1.5rem; }
.sheet h3 + p { margin-bottom: .875rem; }
`;

const LICENCES = `
.month { display: grid; gap: 1.5rem 3rem; grid-template-columns: auto minmax(0, 1fr); align-items: end; }
.month strong { display: block; font: 800 clamp(2.5rem, 7vw, 3.75rem)/1 var(--display); letter-spacing: -.03em; }
.month .days { width: 100%; height: 6rem; }
.states { display: grid; grid-template-columns: repeat(4, 1fr); gap: .75rem; margin: .75rem 0 2.5rem; }
.states .card { padding: 1rem 1.25rem; border-radius: 1.125rem; }
.states strong { display: block; font: 750 1.5rem/1.2 var(--display); }
.licences { display: grid; gap: .75rem; margin: 1rem 0 0; list-style: none; }
.licence { display: grid; gap: 1rem 2rem; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr) auto auto; align-items: center; padding: 1.25rem 1.5rem; }
.licence .title { display: flex; flex-wrap: wrap; align-items: center; gap: .375rem .625rem; margin-bottom: .25rem; }
.state { padding: .0625rem .5625rem; border-radius: 1rem; font-size: .75rem; font-weight: 600; background: color-mix(in srgb, currentColor 14%, transparent); }
.state.active { color: var(--good); } .state.slowed { color: var(--accent); } .state.blocked, .state.ended { color: var(--bad); }
.days rect, .meter rect { fill: var(--accent); }
.month .days rect { fill-opacity: .45; } .month .days rect:last-of-type { fill-opacity: 1; }
.meter { display: block; width: 100%; height: .375rem; margin: .5rem 0; border-radius: 1rem; }
.meter .track { fill: var(--high); }
.notice { margin-bottom: .75rem; }
.notice p { margin-top: .5rem; }
.empty { text-align: center; padding: 3rem 1.5rem; }
@media (max-width: 56rem) { .licence { grid-template-columns: minmax(0, 1fr) auto; } .licence > :first-child, .licence .usage { grid-column: 1 / -1; } }
@media (max-width: 40rem) { .bar { flex-wrap: nowrap; gap: .5rem; } .bar .lockup { height: 1.25rem; } .bar button { padding: 0 .875rem; } .bar .quiet { padding: 0 .25rem; } .month { grid-template-columns: minmax(0, 1fr); } .states { grid-template-columns: repeat(2, 1fr); } .card { padding: 1.25rem; } }
`;

const DOOR = `
.door { display: grid; place-items: center; min-height: 100dvh; padding: 1.25rem; }
.door .card { width: min(26rem, 100%); padding: 2.5rem 2rem; text-align: center; }
.door .lockup { height: 1.75rem; margin-bottom: 2rem; }
.door form { margin-top: 1.75rem; }
.door h1 + p { margin-top: .5rem; }
.door [role=status] { color: var(--bad); }
.door [role=status]:not(:empty) { margin-top: 1rem; }
`;

/** The style sheet of every page the operator sees, in the design's own colours and type. */
export const STYLE = `${TOKENS}${BASE}${CONTROLS}${LICENCES}${DOOR}`;
