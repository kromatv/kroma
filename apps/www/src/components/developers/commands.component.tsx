import { site } from '@kromatv/site-meta';
import { LinkRows } from '#site/components/link-rows.component';
import { Rich } from '#site/components/rich.component';
import { Section } from '#site/components/section.component';
import { plainRich } from '#site/lib/rich';
import { guide } from '#site/lib/developers/guides';
import { m } from '#site/paraglide/messages';

const COMMANDS = [
  { name: 'create', does: m.dev_command_create },
  { name: 'dev', does: m.dev_command_dev },
  { name: 'test', does: m.dev_command_test },
  { name: 'check', does: m.dev_command_check },
  { name: 'audit', does: m.dev_command_audit },
  { name: 'i18n', does: m.dev_command_i18n },
  { name: 'build', does: m.dev_command_build },
  { name: 'login', does: m.dev_command_login },
  { name: 'install', does: m.dev_command_install },
  { name: 'publish', does: m.dev_command_publish },
] as const;

const more = () => [
  {
    href: guide('first-module.md'),
    title: m.dev_more_first(),
    description: m.dev_more_first_body(),
  },
  {
    href: guide('reference.md'),
    title: m.dev_more_manifest(),
    description: plainRich(m.dev_more_manifest_body()),
  },
  { href: site.uiUrl, title: m.dev_more_kit(), description: m.dev_more_kit_body() },
];

/** Every command, then where to read more. */
export function Commands() {
  return (
    <Section
      id="commands"
      title={m.dev_commands_title()}
      lead={<Rich>{m.dev_commands_lead()}</Rich>}
    >
      <dl className="grid gap-x-20 sm:grid-cols-2">
        {COMMANDS.map(({ name, does }) => (
          <div key={name} className="border-t border-border py-5">
            <dt>
              <code dir="ltr" className="font-mono font-semibold">
                kroma {name}
              </code>
            </dt>
            <dd className="mt-1.5 text-pretty text-muted">
              <Rich>{does()}</Rich>
            </dd>
          </div>
        ))}
      </dl>
      <div className="mt-20">
        <LinkRows rows={more()} />
      </div>
    </Section>
  );
}
