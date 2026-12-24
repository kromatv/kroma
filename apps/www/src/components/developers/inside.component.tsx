import { Rich } from '#site/components/rich.component';
import { Section } from '#site/components/section.component';
import { PanelTitle } from '#site/components/title.component';
import { exampleWords } from '#site/lib/developers/example';
import { m } from '#site/paraglide/messages';

const PARTS = [
  { name: 'module.json', says: m.dev_inside_manifest },
  { name: 'server/', says: m.dev_inside_server },
  { name: 'ui/', says: m.dev_inside_ui },
] as const;

const STEPS = [
  m.dev_press_menu,
  m.dev_press_call,
  m.dev_press_write,
  () => m.dev_press_answer({ answer: exampleWords('actions.kept', { title: 'Sintel' }) }),
  m.dev_press_page,
] as const;

function OnePress() {
  return (
    <div className="mt-20 grid gap-x-20 gap-y-10 lg:grid-cols-2">
      <PanelTitle>{m.dev_press_title({ action: exampleWords('actions.keep') })}</PanelTitle>
      <ol>
        {STEPS.map((says, index) => (
          <li key={says()} className="flex gap-6 border-t border-border py-5">
            <span aria-hidden className="w-5 flex-none font-display text-xl font-bold">
              {index + 1}
            </span>
            <p className="text-pretty text-lg leading-relaxed text-muted">
              <Rich>{says()}</Rich>
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** The parts of a module, then all of them at work for one press of a button. */
export function Inside() {
  return (
    <Section id="inside" title={m.dev_inside_title()} lead={m.dev_inside_lead()}>
      <dl className="grid gap-x-12 gap-y-10 lg:grid-cols-3">
        {PARTS.map(({ name, says }) => (
          <div key={name} className="border-t border-border pt-6">
            <dt>
              <code dir="ltr" className="font-mono text-2xl font-semibold">
                {name}
              </code>
            </dt>
            <dd className="mt-3 text-pretty text-lg leading-relaxed text-muted">{says()}</dd>
          </div>
        ))}
      </dl>
      <OnePress />
    </Section>
  );
}
