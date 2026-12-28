import { useState } from 'react';
import { CodeRows } from '#site/components/developers/code-rows.component';
import { ModuleReach } from '#site/components/developers/module-reach.component';
import { Printout } from '#site/components/developers/printout.component';
import { Section } from '#site/components/section.component';
import { PanelTitle } from '#site/components/title.component';
import { CodeLine } from '#site/components/terminal/code-line.component';
import { OUTPUTS } from '#site/lib/developers/outputs';
import { sourceOf } from '#site/lib/developers/scenes';
import { m } from '#site/paraglide/messages';

interface DeclarationProps {
  isDeclared: boolean;
  onDeclare: (isDeclared: boolean) => void;
}

function Declaration({ isDeclared, onDeclare }: Readonly<DeclarationProps>) {
  const { lines, path } = sourceOf('module.json', '"permissions"');
  return (
    <div className="code-window dev-source">
      <div className="code-window-bar" dir="ltr">
        <code className="truncate font-mono text-[0.8125rem] font-medium">{path}</code>
      </div>
      <pre dir="ltr" className="code-window-text flex-1">
        <code className={isDeclared ? 'dev-declared' : 'dev-declared dev-declared-not'}>
          {lines.map((words, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- lines of code keep their order
            <CodeLine key={index} words={words} />
          ))}
        </code>
      </pre>
      <label className="dev-status dev-switch-row">
        <span>{m.dev_ask_switch()}</span>
        <input
          type="checkbox"
          role="switch"
          checked={isDeclared}
          aria-checked={isDeclared}
          onChange={(event) => onDeclare(event.target.checked)}
          className="dev-switch"
        />
      </label>
    </div>
  );
}

const PLACES = [
  { code: '"api.tvmaze.com"', says: m.dev_reach_host },
  { code: '"setting:webhook"', says: m.dev_reach_setting },
  { code: '"lan"', says: m.dev_reach_lan },
  { code: '"public"', says: m.dev_reach_public },
] as const;

/** What a module may reach, with its line in the manifest and without it. */
export function Declared() {
  const [isDeclared, setIsDeclared] = useState(true);
  return (
    <Section title={m.dev_ask_title()} lead={m.dev_ask_lead()}>
      <div className="grid gap-6 lg:grid-cols-2">
        <Declaration isDeclared={isDeclared} onDeclare={setIsDeclared} />
        <div className="min-w-0">
          <Printout
            title={m.dev_start_window()}
            command="bun run kroma test webhook"
            lines={isDeclared ? OUTPUTS.allowed : OUTPUTS.refused}
          />
          <ModuleReach isOnline={isDeclared} />
        </div>
      </div>
      <PanelTitle className="mb-6 mt-20">{m.dev_reach_title()}</PanelTitle>
      <CodeRows rows={PLACES.map(({ code, says }) => ({ code, says: says() }))} />
    </Section>
  );
}
