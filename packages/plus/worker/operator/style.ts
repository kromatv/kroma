/** The operator page's whole style sheet. */
export const STYLE = `
:root { color-scheme: dark; --ground: #0f0f10; --card: #18181a; --line: #2a2a2e; --text: #f2f2f2; --dim: #a5a5ab; --accent: #e2b053; --bad: #e5675f; --good: #6cc08b; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--ground); color: var(--text); font: 15px/1.5 -apple-system, "Segoe UI", Roboto, sans-serif; }
main { max-width: 72rem; margin: 0 auto; padding: 2rem 1rem 4rem; }
h1 { font-size: 1.5rem; margin: 0; }
h2 { font-size: 1rem; margin: 0; overflow-wrap: anywhere; }
p { margin: 0; }
.dim { color: var(--dim); font-size: .875rem; }
.totals { display: flex; flex-wrap: wrap; gap: .75rem; margin: 1.5rem 0; }
.card { background: var(--card); border: 1px solid var(--line); border-radius: 1rem; padding: 1rem; }
.totals .card { flex: 1 1 8rem; }
.totals strong { display: block; font-size: 1.5rem; font-variant-numeric: tabular-nums; }
.licences { display: grid; gap: .75rem; margin: 0 0 2rem; padding: 0; list-style: none; }
.licence { display: grid; gap: 1rem; grid-template-columns: minmax(12rem, 1.4fr) minmax(10rem, 1fr) auto; align-items: center; }
.state { display: inline-block; padding: 0 .5rem; border-radius: 1rem; border: 1px solid currentColor; font-size: .8125rem; }
.active { color: var(--good); } .slowed { color: var(--accent); } .blocked, .ended { color: var(--bad); }
.days rect, .meter rect { fill: var(--accent); }
.meter { display: block; width: 100%; height: 4px; margin: .25rem 0; }
.meter .track { fill: var(--line); }
details { grid-column: 1 / -1; border-top: 1px solid var(--line); padding-top: .75rem; }
summary { cursor: pointer; color: var(--dim); }
form { display: flex; flex-wrap: wrap; gap: .5rem; align-items: end; margin-top: .75rem; }
label { display: grid; gap: .25rem; flex: 1 1 10rem; font-size: .8125rem; color: var(--dim); }
input, select, button { font: inherit; min-height: 2.75rem; padding: 0 .75rem; border-radius: .75rem; border: 1px solid var(--line); background: var(--ground); color: var(--text); }
button { cursor: pointer; background: var(--line); }
button.main { background: var(--accent); border-color: var(--accent); color: #111; }
button.bad { border-color: var(--bad); color: var(--bad); }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
code { font-size: 1.125rem; user-select: all; overflow-wrap: anywhere; }
.notice { border-color: var(--accent); margin-top: 1.5rem; }
@media (max-width: 45rem) { .licence { grid-template-columns: 1fr; } }
`;
