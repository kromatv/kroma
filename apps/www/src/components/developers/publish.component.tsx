import type { ReactNode } from 'react';
import { CopyCommand } from '#site/components/developers/copy-command.component';
import { Printout } from '#site/components/developers/printout.component';
import { StoreEntry } from '#site/components/developers/store-entry.component';
import { Rich } from '#site/components/rich.component';
import { Section } from '#site/components/section.component';
import { CodeLine } from '#site/components/terminal/code-line.component';
import { CodeWindow } from '#site/components/terminal/code-window.component';
import { textLink } from '#site/components/text-link';
import { codeWords } from '#site/lib/code-words';
import { appWords } from '#site/lib/developers/example';
import { COMMUNITY_LIST, guide } from '#site/lib/developers/guides';
import { COMMUNITY_ENTRY, OUTPUTS } from '#site/lib/developers/outputs';
import { m } from '#site/paraglide/messages';

interface Step {
  title: () => string;
  body: () => string;
  shows: () => ReactNode;
}

const registries = () => `${appWords('modules')} › ${appWords('registries')}`;

const commands =
  (...lines: readonly string[]) =>
  () => (
    <div className="flex flex-col items-start gap-3">
      {lines.map((line) => (
        <CopyCommand key={line} command={line} />
      ))}
    </div>
  );

function Entry() {
  return (
    <CodeWindow title="apps/modules/community.json" code={COMMUNITY_ENTRY}>
      {codeWords(COMMUNITY_ENTRY, 'yaml').map((words, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- lines of code keep their order
        <CodeLine key={index} words={words} />
      ))}
    </CodeWindow>
  );
}

const STEPS: readonly Step[] = [
  {
    title: m.dev_pub_check,
    body: m.dev_pub_check_body,
    shows: commands('bun run kroma check', 'bun run kroma audit'),
  },
  {
    title: m.dev_pub_repo,
    body: m.dev_pub_repo_body,
    shows: commands(
      'git add --all && git commit -m "First version"',
      'gh repo create tonight --public --source . --push',
    ),
  },
  {
    title: m.dev_pub_release,
    body: m.dev_pub_release_body,
    shows: () => (
      <Printout
        title={m.dev_start_window()}
        command="bun run kroma publish"
        lines={OUTPUTS.publish}
      />
    ),
  },
  {
    title: m.dev_pub_install,
    body: () => m.dev_pub_install_body({ path: registries() }),
    shows: () => <StoreEntry />,
  },
  {
    title: m.dev_pub_fix,
    body: m.dev_pub_fix_body,
    shows: commands('bun run kroma publish'),
  },
  {
    title: m.dev_pub_list,
    body: m.dev_pub_list_body,
    shows: () => <Entry />,
  },
];

function Stage({ step, at }: Readonly<{ step: Step; at: number }>) {
  return (
    <li className="grid gap-x-20 gap-y-6 border-t border-border py-10 lg:grid-cols-2">
      <div className="flex gap-6">
        <span aria-hidden className="w-5 flex-none font-display text-2xl font-bold">
          {at}
        </span>
        <div className="min-w-0">
          <h3 className="text-2xl font-bold tracking-[-0.025em]">{step.title()}</h3>
          <p className="mt-2 text-pretty text-lg leading-relaxed text-muted">
            <Rich to={COMMUNITY_LIST}>{step.body()}</Rich>
          </p>
        </div>
      </div>
      <div className="min-w-0">{step.shows()}</div>
    </li>
  );
}

/** From a folder on a computer to a catalog any server can add. */
export function Publish() {
  return (
    <Section id="publish" title={m.dev_publish_title()} lead={m.dev_publish_lead()}>
      <ol>
        {STEPS.map((step, index) => (
          <Stage key={step.title()} step={step} at={index + 1} />
        ))}
      </ol>
      <a
        href={guide('publishing.md')}
        target="_blank"
        rel="noreferrer noopener"
        className={`inline-block ${textLink}`}
      >
        {m.dev_guide()}
      </a>
    </Section>
  );
}
