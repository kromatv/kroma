import { Badge } from '@kromatv/ui/kit/atoms/badge';
import { Box, Column, Row } from '@kromatv/ui/kit/atoms/box';
import { Button } from '@kromatv/ui/kit/atoms/button';
import { Divider } from '@kromatv/ui/kit/atoms/divider';
import { Img } from '@kromatv/ui/kit/atoms/img';
import { Text } from '@kromatv/ui/kit/atoms/text';
import { CopyButton } from '@kromatv/ui/kit/molecules/copy-button';
import { EmptyState } from '@kromatv/ui/kit/molecules/empty-state';
import { site } from '@kromatv/site-meta';
import { RegistryUrl } from '#site/components/registry-url.component';
import { type CommunityModule, type CommunityRegistry, descriptorUrl } from '#site/lib/community';

const HOW_TO_LIST = `${site.repo}/blob/main/modules/README.md#list-it-on-moduleskromatv`;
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

function Listed({ registries }: Readonly<{ registries: readonly CommunityRegistry[] }>) {
  if (registries.length === 0) {
    return (
      <EmptyState.Root size="sm" icon="users">
        <EmptyState.Title>No community registry yet</EmptyState.Title>
        <EmptyState.Hint>Publish yours with kroma publish, then ask for it here.</EmptyState.Hint>
      </EmptyState.Root>
    );
  }
  return (
    <Row gap={16} wrap align="stretch">
      {registries.map((r) => (
        <RegistryCard key={r.id} registry={r} />
      ))}
    </Row>
  );
}

function HowToList() {
  return (
    <Row gap={8} wrap align="center">
      <Text color="textDim" variant="meta">
        Wrote a module? Publish it with kroma publish, then open a pull request that adds your
        registry to apps/modules/community.json.
      </Text>
      <Button
        variant="ghost"
        size="sm"
        iconRight="chevron-right"
        label="How to list a registry"
        href={HOW_TO_LIST}
        role="link"
      />
    </Row>
  );
}

/** The community registry's URL, the registries it gathers as the reviewed list
 *  names them, and how to add one. */
export function CommunityRegistries({
  registry,
  registries,
}: Readonly<{ registry: string; registries: readonly CommunityRegistry[] }>) {
  return (
    <Column gap={20} nativeID="community">
      <Column gap={4}>
        <Text variant="overline" color="accentText">
          Community
        </Text>
        <Text color="textDim" variant="meta">
          Registries their authors publish and maintain, gathered at one URL. Each was reviewed when
          it joined this list, and serves only the ids under its own prefix.
        </Text>
      </Column>
      <RegistryUrl
        url={registry}
        note="A KROMA server can also turn on Community modules under Admin → Modules → Registries."
      />
      <Listed registries={registries} />
      <HowToList />
    </Column>
  );
}
