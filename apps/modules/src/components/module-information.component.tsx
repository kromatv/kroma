import { Row } from '@kromatv/ui/kit/atoms/box';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { CopyButton } from '@kromatv/ui/kit/molecules/copy-button';
import { ListRow } from '@kromatv/ui/kit/molecules/list-row';
import { Section } from '@kromatv/ui/kit/molecules/section';
import { type Fact, factsOf, linksOf, type ModuleLink } from '#site/lib/facts';
import type { ListedModule } from '#site/lib/listed-module';

function FactRow({ label, value, copy }: Readonly<Fact>) {
  return (
    <ListRow.Root size="sm">
      <ListRow.Label>
        <Text variant="meta" color="textMuted">
          {label}
        </Text>
      </ListRow.Label>
      <ListRow.Trailing shrink>
        <Row gap={4} shrink={1} minW={0}>
          <Text variant="meta" lines={2}>
            {value}
          </Text>
          {copy ? <CopyButton value={copy} label={`Copy ${label.toLowerCase()}`} iconOnly /> : null}
        </Row>
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

function LinkRow({ label, icon, url }: Readonly<ModuleLink>) {
  return (
    <ListRow.Root icon={icon} size="sm" href={url} role="link" chevron="external-link">
      <ListRow.Label>{label}</ListRow.Label>
    </ListRow.Root>
  );
}

interface ModuleInformationProps {
  module: ListedModule;
  /** The day the module's version came out. */
  released: string | undefined;
}

/** What there is to know of a module before trusting it, and where its source,
 *  its site and its licence are. */
export function ModuleInformation({ module, released }: Readonly<ModuleInformationProps>) {
  const links = linksOf(module);
  return (
    <>
      <Section.Root>
        <Section.Header>
          <Section.Title>Information</Section.Title>
        </Section.Header>
        <ListRow.Group>
          {factsOf(module, released).map((fact) => (
            <FactRow key={fact.label} {...fact} />
          ))}
        </ListRow.Group>
      </Section.Root>
      {links.length > 0 ? (
        <Section.Root>
          <Section.Header>
            <Section.Title>Links</Section.Title>
          </Section.Header>
          <ListRow.Group>
            {links.map((link) => (
              <LinkRow key={link.label} {...link} />
            ))}
          </ListRow.Group>
        </Section.Root>
      ) : null}
    </>
  );
}
