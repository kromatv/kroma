import { SaveLoop } from '#site/components/developers/save-loop.component';
import { Rich } from '#site/components/rich.component';
import { Section } from '#site/components/section.component';
import { TypedCommand } from '#site/components/terminal/typed-command.component';
import { m } from '#site/paraglide/messages';

const COMMANDS = `bunx @kromatv/sdk create tv.acme.tonight
cd tv.acme.tonight
bunx kroma dev`;

const STEPS = [
  { id: 'create', title: m.dev_step_create_title, body: m.dev_step_create_body },
  { id: 'dev', title: m.dev_step_dev_title, body: m.dev_step_dev_body },
  { id: 'save', title: m.dev_step_save_title, body: m.dev_step_save_body },
] as const;

/** From an empty folder to a page inside KROMA, then the loop of saving and looking. */
export function Start() {
  return (
    <Section id="create" title={m.dev_start_title()} lead={<Rich>{m.dev_start_lead()}</Rich>}>
      <div className="grid items-center gap-x-20 gap-y-12 lg:grid-cols-2">
        <div className="min-w-0">
          <TypedCommand
            title={m.dev_start_window()}
            code={COMMANDS}
            outcome={m.dev_start_outcome()}
          />
        </div>
        <ol className="min-w-0 space-y-8">
          {STEPS.map(({ id, title, body }) => (
            <li key={id}>
              <h3 className="text-2xl font-bold tracking-[-0.025em]">{title()}</h3>
              <p className="mt-2 text-pretty leading-relaxed text-muted">
                <Rich>{body()}</Rich>
              </p>
            </li>
          ))}
        </ol>
      </div>
      <SaveLoop />
    </Section>
  );
}
