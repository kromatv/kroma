import { Badge } from '@kromatv/ui/kit/atoms/badge';
import { Box, Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { Divider } from '@kromatv/ui/kit/atoms/divider';
import { Img } from '@kromatv/ui/kit/atoms/img';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { CopyButton } from '@kromatv/ui/kit/molecules/copy-button';
import { ListRow } from '@kromatv/ui/kit/molecules/list-row';
import { Section } from '@kromatv/ui/kit/molecules/section';
import { site } from '@kromatv/site-meta';
import { type CommunityModule, type CommunityRegistry, descriptorUrl } from '#site/lib/community';

const HOW_TO_LIST = `${site.repo}/blob/main/docs/modules/publishing.md#list-it-on-moduleskromatv`;
const ICON = 36;
const ICON_RADIUS = 9;

function ModuleLine({ module: m }: Readonly<{ module: CommunityModule }>) {
  return (
    <Row gap={12} align="center">
      <Box bg="surface2" radius={ICON_RADIUS} w={ICON} h={ICON} shrink={0}>
        <Img src={m.icon} fill fit="cover" radius={ICON_RADIUS} />
      </Box>
      <Column gap={2} grow={1} shrink={1} minW={0}>
        <Row gap={8} align="baseline" wrap>
          <Text lines={1}>{m.name}</Text>
          <Badge tone="neutral">v{m.version}</Badge>
        </Row>
        {m.summary ? (
          <Text color="textMuted" variant="meta" lines={2}>
            {m.summary}
          </Text>
        ) : null}
      </Column>
    </Row>
  );
}

function RegistryLinks({ registry: r }: Readonly<{ registry: CommunityRegistry }>) {
  const url = descriptorUrl(r);
  return (
    <Row gap={8} wrap align="center">
      <Box grow={1} shrink={1} basis={200} minW={0}>
        <Text font="mono" variant="meta" lines={1}>
          {url}
        </Text>
      </Box>
      <CopyButton value={url} label="Copy URL" copiedLabel="Copied" size="sm" />
      <Button
        variant="ghost"
        size="sm"
        icon="brand-github"
        label="Source"
        href={`https://github.com/${r.repo}`}
        role="link"
      />
    </Row>
  );
}

function RegistryTitle({ registry: r }: Readonly<{ registry: CommunityRegistry }>) {
  return (
    <Column gap={4}>
      <Text variant="title" lines={2}>
        {r.name}
      </Text>
      <Row gap={8} wrap align="baseline">
        <Text color="textDim" variant="meta" lines={1}>
          by {r.author}
        </Text>
        <Text color="textDim" variant="meta" font="mono" lines={1}>
          {r.prefix}.*
        </Text>
      </Row>
    </Column>
  );
}

function RegistryCard({ registry: r }: Readonly<{ registry: CommunityRegistry }>) {
  return (
    <Box
      bg="surface1"
      border="border"
      radius="xl"
      p={22}
      gap={14}
      grow={1}
      shrink={1}
      basis={360}
      maxW={520}
    >
      <RegistryTitle registry={r} />
      <Column gap={10}>
        {r.modules.map((m) => (
          <ModuleLine key={m.id} module={m} />
        ))}
      </Column>
      <Column gap={14} mt="auto">
        <Divider />
        <RegistryLinks registry={r} />
      </Column>
    </Box>
  );
}

function HowToList({ first }: Readonly<{ first: boolean }>) {
  return (
    <ListRow.Root icon="users" href={HOW_TO_LIST} role="link" chevron="external-link">
      <ListRow.Label>{first ? 'Be the first to list yours' : 'List yours'}</ListRow.Label>
      <ListRow.Hint>
        Publish it with kroma publish, then open a pull request that adds its registry.
      </ListRow.Hint>
    </ListRow.Root>
  );
}

function Address({ url }: Readonly<{ url: string }>) {
  return (
    <ListRow.Root icon="link">
      <ListRow.Label>{url.replace(/^https?:\/\//, '')}</ListRow.Label>
      <ListRow.Hint>Add it on your server under Admin, Modules, Registries.</ListRow.Hint>
      <ListRow.Trailing>
        <CopyButton value={url} label="Copy the address" iconOnly />
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

/** The community registry's URL, the registries it gathers as the reviewed list
 *  names them, and how to add one. */
export function CommunityRegistries({
  registry,
  registries,
}: Readonly<{ registry: string; registries: readonly CommunityRegistry[] }>) {
  return (
    <Section.Root nativeID="community">
      <Section.Header>
        <Section.Title size="shelf">From the community</Section.Title>
      </Section.Header>
      <Text color="textMuted">
        Modules their authors publish and maintain, gathered at one address. Each registry was
        reviewed when it joined, and serves only the modules under its own name.
      </Text>
      {registries.length > 0 ? (
        <Row gap={16} wrap align="stretch">
          {registries.map((r) => (
            <RegistryCard key={r.id} registry={r} />
          ))}
        </Row>
      ) : null}
      <ListRow.Group>
        <Address url={registry} />
        <HowToList first={registries.length === 0} />
      </ListRow.Group>
    </Section.Root>
  );
}
